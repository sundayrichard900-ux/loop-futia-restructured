import { createClient } from "npm:@supabase/supabase-js@2";
import { authorizeLoopModerator } from "../_shared/moderation/moderator-auth.ts";
import { parseReviewQueueRequest } from "../_shared/moderation/review-queue-input.ts";

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      "Vary": "Authorization",
    },
  });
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

Deno.serve(async (request) => {
  if (request.method !== "POST") {
    return jsonResponse({ error: "Method not allowed." }, 405);
  }

  const admin = createAdminClient();
  if (!admin) {
    return jsonResponse({ error: "Moderator review is temporarily unavailable." }, 503);
  }

  const authorization = await authorizeLoopModerator(
    request.headers.get("Authorization"),
    {
      getUser: async (accessToken) => {
        const { data, error } = await admin.auth.getUser(accessToken);
        return { userId: data.user?.id ?? null, error };
      },
      getActiveRole: async (userId) => {
        const { data, error } = await admin
          .from("loop_moderators")
          .select("role")
          .eq("user_id", userId)
          .eq("active", true)
          .maybeSingle();
        return {
          role: typeof data?.role === "string" ? data.role : null,
          error,
        };
      },
    },
  );

  switch (authorization.status) {
    case "unauthorized":
      return jsonResponse({ error: "A valid signed-in session is required." }, 401);
    case "forbidden":
      return jsonResponse({ error: "Platform moderator access is required." }, 403);
    case "unavailable":
      return jsonResponse({ error: "Moderator authorization is temporarily unavailable." }, 503);
    case "authorized":
      break;
  }

  if (!request.headers.get("content-type")?.toLowerCase().includes("application/json")) {
    return jsonResponse({ error: "A JSON request body is required." }, 415);
  }

  const rawBody = await request.text();
  if (rawBody.length > 8_192) {
    return jsonResponse({ error: "Request body is too large." }, 413);
  }

  let decoded: unknown;
  try {
    decoded = JSON.parse(rawBody);
  } catch {
    return jsonResponse({ error: "Request body is not valid JSON." }, 400);
  }

  const input = parseReviewQueueRequest(decoded);
  if (!input) {
    return jsonResponse({ error: "Review request is invalid." }, 400);
  }

  if (input.action === "list") {
    const { data, error } = await admin.rpc("list_loop_public_post_reports", {
      p_limit: input.limit ?? 30,
      p_before_created_at: input.beforeCreatedAt ?? null,
      p_before_id: input.beforeId ?? null,
    });

    if (error || !Array.isArray(data)) {
      return jsonResponse({ error: "The public-post review queue is unavailable." }, 503);
    }

    return jsonResponse({
      items: data,
      nextCursor: data.length === (input.limit ?? 30)
        ? {
          beforeCreatedAt: data[data.length - 1].reported_at,
          beforeId: data[data.length - 1].report_id,
        }
        : null,
    });
  }

  const { data, error } = await admin.rpc("record_loop_public_post_report_decision", {
    p_report_id: input.reportId,
    p_actor_user_id: authorization.userId,
    p_decision: input.decision,
    p_rationale: input.rationale,
  });

  if (error) {
    return jsonResponse({ error: "The moderation decision could not be recorded." }, 503);
  }
  if (data !== true) {
    return jsonResponse({
      error: "This report is no longer eligible for review, or the post is no longer public.",
    }, 409);
  }

  return jsonResponse({
    recorded: true,
    reportId: input.reportId,
    decision: input.decision,
  });
});
