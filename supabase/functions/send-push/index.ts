import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
const expoAccessToken = Deno.env.get('EXPO_ACCESS_TOKEN');

const admin = createClient(supabaseUrl, serviceRoleKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const copyFor = (kind: string, actor: string) => {
  switch (kind) {
    case 'like': return { title: actor + ' liked your post', body: 'Open LOOP to see the activity.' };
    case 'comment': return { title: actor + ' commented on your post', body: 'Open LOOP to join the conversation.' };
    case 'reply': return { title: actor + ' replied to your comment', body: 'Open LOOP to see the reply.' };
    case 'follow': return { title: actor + ' followed you', body: 'Open LOOP to view their profile.' };
    case 'repost': return { title: actor + ' reposted your post', body: 'Open LOOP to see their repost.' };
    case 'message': return { title: actor + ' sent you a message', body: 'Open LOOP to reply.' };
    case 'community_request': return { title: actor + ' requested to join', body: 'Review the community request on LOOP.' };
    case 'community_join': return { title: 'Your community request was approved', body: 'Open LOOP to join the conversation.' };
    default: return { title: 'New activity on LOOP', body: 'Open LOOP to view your notification.' };
  }
};

Deno.serve(async request => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method !== 'POST') return new Response('Method not allowed', { status: 405, headers: corsHeaders });
  if (!supabaseUrl || !serviceRoleKey || !anonKey) {
    return new Response(JSON.stringify({ error: 'Server environment is incomplete.' }), { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  }
  const authorization = request.headers.get('Authorization');
  if (!authorization) return new Response(JSON.stringify({ error: 'Authentication required.' }), { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: userResult, error: userError } = await userClient.auth.getUser();
  if (userError || !userResult.user) return new Response(JSON.stringify({ error: 'Invalid session.' }), { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

  try {
    const body = await request.json();
    const notificationId = String(body.notification_id ?? '');
    if (!notificationId) return new Response(JSON.stringify({ error: 'notification_id is required.' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    const { data: notification, error: notificationError } = await admin.from('notifications')
      .select('id,recipient_id,actor_id,kind,entity_type,entity_id,payload')
      .eq('id', notificationId).maybeSingle();
    if (notificationError) throw notificationError;
    if (!notification || notification.actor_id !== userResult.user.id || notification.recipient_id === userResult.user.id) {
      return new Response(JSON.stringify({ error: 'Notification dispatch is not permitted.' }), { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }
    const [blockResult, muteResult] = await Promise.all([
      admin.from('user_blocks').select('blocker_id').or(
        'and(blocker_id.eq.' + notification.recipient_id + ',blocked_id.eq.' + notification.actor_id + '),and(blocker_id.eq.' + notification.actor_id + ',blocked_id.eq.' + notification.recipient_id + ')'
      ).limit(1),
      admin.from('user_mutes').select('muter_id').eq('muter_id', notification.recipient_id).eq('muted_id', notification.actor_id).limit(1),
    ]);
    if (blockResult.error) throw blockResult.error;
    if (muteResult.error) throw muteResult.error;
    if ((blockResult.data ?? []).length || (muteResult.data ?? []).length) {
      return new Response(JSON.stringify({ sent: 0, reason: 'Recipient filters this actor.' }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    const { data: preferences, error: preferencesError } = await admin
      .from('user_notification_preferences')
      .select('push_enabled,social_enabled,messaging_enabled,community_enabled')
      .eq('user_id', notification.recipient_id)
      .maybeSingle();
    if (preferencesError) throw preferencesError;
    const socialKinds = new Set(['like', 'comment', 'reply', 'follow', 'repost']);
    const communityKinds = new Set(['community_request', 'community_join']);
    const categoryEnabled = socialKinds.has(notification.kind)
      ? preferences?.social_enabled !== false
      : notification.kind === 'message'
        ? preferences?.messaging_enabled !== false
        : communityKinds.has(notification.kind)
          ? preferences?.community_enabled !== false
          : true;
    if (preferences?.push_enabled === false || !categoryEnabled) {
      return new Response(JSON.stringify({ sent: 0, reason: 'Recipient notification preferences disable this category.' }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    const { data: recipientTokens, error: tokenError } = await admin.from('push_tokens')
      .select('token').eq('user_id', notification.recipient_id);
    if (tokenError) throw tokenError;
    const tokens = (recipientTokens ?? []).map(item => item.token).filter(Boolean);
    if (!tokens.length) return new Response(JSON.stringify({ sent: 0, reason: 'No registered devices.' }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

    const { data: actor } = await admin.from('profiles').select('display_name').eq('id', userResult.user.id).maybeSingle();
    const copy = copyFor(notification.kind, actor?.display_name ?? 'Someone');
    const data: Record<string, unknown> = { notificationId: notification.id, kind: notification.kind };
    if (notification.entity_type === 'conversation') data.conversationId = notification.entity_id;
    if (notification.entity_type === 'post') data.postId = notification.entity_id;
    if (notification.entity_type === 'community') data.communityId = notification.entity_id;
    if (notification.entity_type === 'profile') data.profileId = notification.entity_id;
    const messages = tokens.map(to => ({
      to, title: copy.title, body: copy.body, sound: 'default', channelId: 'default', data,
    }));
    const headers: Record<string, string> = { 'Content-Type': 'application/json', Accept: 'application/json' };
    if (expoAccessToken) headers.Authorization = 'Bearer ' + expoAccessToken;
    const results = [];
    for (let offset = 0; offset < messages.length; offset += 100) {
      const batch = messages.slice(offset, offset + 100);
      const response = await fetch('https://exp.host/--/api/v2/push/send', {
        method: 'POST', headers, body: JSON.stringify(batch),
      });
      const result = await response.json();
      if (!response.ok) throw new Error('Expo Push Service returned HTTP ' + response.status);
      results.push(result);
    }
    return new Response(JSON.stringify({ sent: messages.length, results }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  } catch (error) {
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : 'Push delivery failed.' }), { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  }
});
