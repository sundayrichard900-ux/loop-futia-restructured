import { createClient } from "npm:@supabase/supabase-js@2";
import { authorizeLoopModerator } from "../_shared/moderation/moderator-auth.ts";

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

  // Legacy fallback supports existing local environments during key migration.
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
    return jsonResponse({ error: "Moderator authorization is unavailable." }, 503);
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

  if (authorization.status === "unauthorized") {
    return jsonResponse({ error: "A valid signed-in session is required." }, 401);
  }
  if (authorization.status === "forbidden") {
    return jsonResponse({ error: "Platform moderator access is required." }, 403);
  }
  if (authorization.status === "unavailable") {
    return jsonResponse({ error: "Moderator authorization is temporarily unavailable." }, 503);
  }

  return jsonResponse({
    authorized: true,
    role: authorization.role,
  });
});
