import { AIProviderError } from "../_shared/ai/contracts.ts";
import { GroqClassificationProvider } from "../_shared/ai/groq-provider.ts";

const MAX_BODY_BYTES = 8_192;
const MAX_CONTENT_LENGTH = 3_000;
const ALLOWED_REPORT_REASONS = new Set([
  "spam", "harassment", "hate", "violence", "sexual_content",
  "misinformation", "impersonation", "other",
]);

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
    const raw = await readBodyWithinLimit(request);
    body = JSON.parse(raw);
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

  try {
    const provider = new GroqClassificationProvider();
    const classification = await provider.classify({
      content: input.content,
      reportReason: input.reportReason as string | undefined,
    });
    return jsonResponse({
      mode: "synthetic-test",
      provider: provider.name,
      classification,
      moderationDecision: "human_review_required",
    });
  } catch (error) {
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
