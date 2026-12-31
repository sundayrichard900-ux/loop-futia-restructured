import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Content-Type': 'application/json',
};

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: corsHeaders });
}

Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (request.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed.' }, 405);
  }

  const authorization = request.headers.get('Authorization');
  if (!authorization?.startsWith('Bearer ')) {
    return jsonResponse({ error: 'Authentication is required.' }, 401);
  }

  let body: { confirmation?: string };
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: 'A valid confirmation request is required.' }, 400);
  }

  if (body.confirmation !== 'DELETE') {
    return jsonResponse({ error: 'Explicit account-deletion confirmation is required.' }, 400);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? Deno.env.get('SUPABASE_PUBLISHABLE_KEY');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? Deno.env.get('SUPABASE_SECRET_KEY');

  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    console.error('Account deletion is missing required Supabase environment configuration.');
    return jsonResponse({ error: 'Account deletion is temporarily unavailable.' }, 503);
  }

  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: userData, error: userError } = await userClient.auth.getUser();
  if (userError || !userData.user) {
    return jsonResponse({ error: 'Your session could not be verified. Sign in again and retry.' }, 401);
  }

  const lastSignInAt = userData.user.last_sign_in_at
    ? Date.parse(userData.user.last_sign_in_at)
    : 0;
  if (!lastSignInAt || Date.now() - lastSignInAt > 10 * 60 * 1000) {
    return jsonResponse({ error: 'For security, confirm your password again before deleting your account.' }, 401);
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  // The verified user ID comes only from the validated bearer token.
  // Existing profile, post, comment, like, follow and consent rows cascade
  // from auth.users through their user-owned foreign keys.
  const { error: deletionError } = await adminClient.auth.admin.deleteUser(userData.user.id);

  if (deletionError) {
    console.error('Account deletion failed:', deletionError.message);
    return jsonResponse({ error: 'Your account could not be deleted. Please contact privacy support.' }, 500);
  }

  return jsonResponse({ success: true });
});
