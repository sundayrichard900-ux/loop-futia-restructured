import { createClient } from "npm:@supabase/supabase-js@2";
import { authorizeLoopModerator } from "../_shared/moderation/moderator-auth.ts";

type Role = "admin" | "moderator";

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
      const keys = JSON.parse(secretKeysJson) as Record<string, unknown>;
      if (typeof keys.default === "string") secretKey = keys.default;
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
  if (!admin) return jsonResponse({ error: "AI operations data is unavailable." }, 503);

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
        return { role: typeof data?.role === "string" ? data.role : null, error };
      },
    },
  );

  if (authorization.status === "unauthorized") {
    return jsonResponse({ error: "A valid signed-in session is required." }, 401);
  }
  if (authorization.status === "forbidden") {
    return jsonResponse({ error: "Platform admin access is required." }, 403);
  }
  if (authorization.status === "unavailable") {
    return jsonResponse({ error: "Platform authorization is temporarily unavailable." }, 503);
  }
  if (authorization.role !== "admin") {
    return jsonResponse({ error: "Platform admin access is required." }, 403);
  }

  const now = new Date();
  const dayKey = now.toISOString().slice(0, 10);
  const monthKey = now.toISOString().slice(0, 7);
  const since = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString();
  const privateDb = admin.schema("private");

  const [configResult, budgetsResult, bucketsResult, eventsResult] = await Promise.all([
    privateDb.from("loop_ai_runtime_config")
      .select("enabled,synthetic_only,approved_providers,global_daily_request_limit,global_monthly_request_limit,task_daily_request_limit,updated_at")
      .eq("singleton", true)
      .maybeSingle(),
    privateDb.from("loop_ai_provider_token_budgets")
      .select("provider,daily_token_limit,monthly_token_limit,updated_at")
      .order("provider", { ascending: true }),
    privateDb.from("loop_ai_quota_buckets")
      .select("bucket_period,bucket_key,task_key,request_count,token_count,updated_at")
      .in("bucket_period", ["day", "month"])
      .in("bucket_key", [dayKey, monthKey]),
    privateDb.from("loop_ai_usage_events")
      .select("id,task,provider,model,input_chars,input_tokens,output_tokens,reserved_tokens,usage_confirmed,latency_ms,outcome,created_at")
      .gte("created_at", since)
      .order("created_at", { ascending: false })
      .limit(50),
  ]);

  if (configResult.error || budgetsResult.error || bucketsResult.error || eventsResult.error) {
    return jsonResponse({ error: "AI operations data could not be loaded." }, 503);
  }

  return jsonResponse({
    generatedAt: now.toISOString(),
    runtime: configResult.data ?? null,
    providerBudgets: budgetsResult.data ?? [],
    quotaBuckets: bucketsResult.data ?? [],
    recentUsage: eventsResult.data ?? [],
    windowDays: 30,
  });
});
