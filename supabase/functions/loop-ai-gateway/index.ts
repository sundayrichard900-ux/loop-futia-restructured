import { createClient } from "npm:@supabase/supabase-js@2";
import { AIProviderError } from "../_shared/ai/contracts.ts";
import { GroqClassificationProvider } from "../_shared/ai/groq-provider.ts";
import { classifyWithFallback } from "../_shared/ai/provider-router.ts";

const MAX_BODY_BYTES = 8_192;
const MAX_CONTENT_LENGTH = 3_000;
const RESERVED_TOKENS_PER_REQUEST = 16_384; // conservative prompt + output reservation
const ALLOWED_REPORT_REASONS = new Set([
  "spam", "harassment", "hate", "violence", "sexual_content",
  "misinformation", "impersonation", "other",
]);

type UsageOutcome = "succeeded" | "rate_limited" | "quota_exhausted" | "failed";

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

function constantTimeEquals(left: string, right: string): boolean {
  const length = Math.max(left.length, right.length);
  let difference = left.length ^ right.length;
  for (let index = 0; index < length; index += 1) {
    difference |= (left.charCodeAt(index) || 0) ^ (right.charCodeAt(index) || 0);
  }
  return difference === 0;
}

class RequestTooLargeError extends Error {}

async function readBodyWithinLimit(request: Request): Promise<string> {
  const reader = request.body?.getReader();
  if (!reader) return "";

  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > MAX_BODY_BYTES) {
        await reader.cancel();
        throw new RequestTooLargeError();
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const body = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(body);
}

function createAdminClient() {
  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  let secretKey = "";

  const secretKeysJson = Deno.env.get("SUPABASE_SECRET_KEYS");
  if (secretKeysJson) {
    try {
      const secretKeys = JSON.parse(secretKeysJson) as Record<string, unknown>;
      if (typeof secretKeys.default === "string") secretKey = secretKeys.default;
    } catch {
      return null;
    }
  }

  if (!secretKey) secretKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  if (!supabaseUrl || !secretKey) return null;

  return createClient(supabaseUrl, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

type AdminClient = NonNullable<ReturnType<typeof createAdminClient>>;

async function finishUsage(
  admin: AdminClient,
  usageEventId: string,
  outcome: UsageOutcome,
  startedAt: number,
  provider: string,
  model: string,
  inputTokens: number,
  outputTokens: number,
  actualTokens: number | null,
): Promise<boolean> {
  const { error } = await admin.rpc("finish_loop_ai_usage", {
    p_usage_event_id: usageEventId,
    p_outcome: outcome,
    p_latency_ms: Math.max(0, Math.min(120_000, Math.round(performance.now() - startedAt))),
    p_output_tokens: outputTokens,
    p_input_tokens: inputTokens,
    p_actual_tokens: actualTokens,
    p_provider: provider,
    p_model: model,
  });
  return !error;
}

Deno.serve(async (request) => {
  if (request.method !== "POST") return jsonResponse({ error: "Method not allowed." }, 405);

  if (Deno.env.get("LOOP_AI_ENABLED") !== "true" ||
      Deno.env.get("LOOP_AI_SYNTHETIC_TESTS_ONLY") !== "true") {
    return jsonResponse({ error: "The AI gateway is disabled." }, 503);
  }

  const expectedToken = Deno.env.get("LOOP_AI_INTERNAL_TOKEN") ?? "";
  const suppliedToken = request.headers.get("x-loop-ai-internal-token") ?? "";
  if (!expectedToken) return jsonResponse({ error: "The AI gateway is not configured." }, 503);
  if (suppliedToken.length > 512 || !constantTimeEquals(expectedToken, suppliedToken)) {
    return jsonResponse({ error: "Unauthorized." }, 401);
  }

  const declaredLength = Number(request.headers.get("content-length") ?? "0");
  if (declaredLength > MAX_BODY_BYTES) return jsonResponse({ error: "Request is too large." }, 413);

  let body: unknown;
  try {
    body = JSON.parse(await readBodyWithinLimit(request));
  } catch (error) {
    if (error instanceof RequestTooLargeError) {
      return jsonResponse({ error: "Request is too large." }, 413);
    }
    return jsonResponse({ error: "A valid JSON request is required." }, 400);
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return jsonResponse({ error: "Invalid request body." }, 400);
  }
  const input = body as Record<string, unknown>;
  if (input.task !== "classify_public_content" || input.source !== "synthetic_test") {
    return jsonResponse({ error: "Only synthetic classification tests are enabled." }, 403);
  }
  if (typeof input.content !== "string" || input.content.trim().length === 0 ||
      input.content.length > MAX_CONTENT_LENGTH) {
    return jsonResponse({ error: "Content is empty or exceeds the allowed size." }, 400);
  }
  if (input.reportReason !== undefined &&
      (typeof input.reportReason !== "string" || !ALLOWED_REPORT_REASONS.has(input.reportReason))) {
    return jsonResponse({ error: "Unsupported report reason." }, 400);
  }

  const model = Deno.env.get("LOOP_AI_GROQ_MODEL") ?? "";
  const apiKey = Deno.env.get("LOOP_AI_GROQ_API_KEY") ?? "";
  if (!model || !apiKey) return jsonResponse({ error: "The AI provider is not configured." }, 503);

  const admin = createAdminClient();
  if (!admin) return jsonResponse({ error: "AI quota controls are unavailable." }, 503);

  const provider = new GroqClassificationProvider({ apiKey, model });
  const { data: quotaData, error: quotaError } = await admin.rpc("consume_loop_ai_quota", {
    p_task: "classify_public_content",
    p_source: "synthetic_test",
    p_provider: provider.name,
    p_model: model,
    p_input_chars: input.content.length,
    p_reserved_tokens: RESERVED_TOKENS_PER_REQUEST,
  });

  if (quotaError) return jsonResponse({ error: "AI quota controls are unavailable." }, 503);
  const quotaRow = Array.isArray(quotaData) ? quotaData[0] : quotaData;
  if (!quotaRow || typeof quotaRow !== "object") {
    return jsonResponse({ error: "AI quota controls returned an invalid response." }, 503);
  }
  const quota = quotaRow as { allowed?: unknown; reason?: unknown; usage_event_id?: unknown };
  if (quota.allowed !== true) {
    const reason = typeof quota.reason === "string" ? quota.reason : "disabled";
    const status = reason.includes("quota") ? 429 : reason === "synthetic_only" ? 403 : 503;
    return jsonResponse({ error: "AI classification is not available.", code: reason }, status);
  }
  if (typeof quota.usage_event_id !== "string") {
    return jsonResponse({ error: "AI usage accounting returned an invalid event." }, 503);
  }

  const usageEventId = quota.usage_event_id;
  const startedAt = performance.now();

  try {
    // The router is integrated, but only Groq is currently eligible here.
    // Cloudflare remains excluded until its free-neuron budget can be enforced
    // against actual model usage rather than a request-count estimate.
    const routed = await classifyWithFallback([provider], {
      content: input.content,
      reportReason: input.reportReason as string | undefined,
    });
    let recorded = false;
    try {
      recorded = await finishUsage(admin, usageEventId, "succeeded", startedAt, routed.provider, model, routed.usage?.inputTokens ?? 0, routed.usage?.outputTokens ?? 0, routed.usage ? routed.usage.inputTokens + routed.usage.outputTokens : null);
    } catch {
      recorded = false;
    }
    if (!recorded) return jsonResponse({ error: "AI usage accounting could not be finalized." }, 503);

    return jsonResponse({
      mode: "synthetic-test",
      provider: routed.provider,
      classification: routed.classification,
      moderationDecision: "human_review_required",
    });
  } catch (error) {
    const outcome: UsageOutcome = error instanceof AIProviderError &&
        error.code === "rate_limited" ? "rate_limited"
      : error instanceof AIProviderError && error.code === "quota_exhausted" ? "quota_exhausted"
      : "failed";
    try {
      await finishUsage(admin, usageEventId, outcome, startedAt, provider.name, model, provider.usage?.inputTokens ?? 0, provider.usage?.outputTokens ?? 0, provider.usage ? provider.usage.inputTokens + provider.usage.outputTokens : null);
    } catch {
      // The usage event remains marked as started for later operational review.
    }

    if (error instanceof AIProviderError) {
      const status = error.code === "configuration" ? 503
        : error.code === "rate_limited" || error.code === "quota_exhausted" ? 429
        : 502;
      return jsonResponse({
        error: "AI classification is temporarily unavailable.",
        code: error.code,
      }, status);
    }
    return jsonResponse({ error: "AI classification failed." }, 502);
  }
});
