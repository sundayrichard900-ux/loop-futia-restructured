import { dispatchPushForEvent } from './notifications';
import { supabase } from './supabase';
import { listQueuedMessages, removeQueuedMessage, updateQueuedMessageFailure } from './offline-cache';

export type MessageType = 'text' | 'image' | 'audio' | 'file';
export type ChatMessage = {
  id: string; conversationId: string; clientMessageId: string; senderId: string;
  senderName: string; senderAvatar: string | null; body: string;
  type: MessageType | 'system';
  media: Array<{ path?: string; url?: string; mimeType?: string; durationMs?: number; waveform?: number[]; aspectRatio?: number }>;
  replyToId: string | null; createdAt: string; editedAt: string | null;
  deletedAt: string | null; status: 'sending' | 'sent' | 'failed'; readAt: string | null;
};
export type ConversationSummary = {
  id: string; kind: 'direct' | 'group'; title: string; subtitle: string;
  avatarUrl: string | null; lastMessage: string; lastMessageAt: string;
  unreadCount: number; pinned: boolean; members: Array<{ id: string; name: string; avatarUrl: string | null }>;
};
export type PersonResult = { id: string; username: string; displayName: string; avatarUrl: string | null };
type MemberRow = {
  conversation_id: string; role: string; last_read_at: string | null; pinned_at: string | null;
  conversations: { id: string; kind: 'direct' | 'group'; title: string | null; created_at: string; last_message_at: string; updated_at: string } | null;
};

export function createClientMessageId() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, character => {
    const random = Math.floor(Math.random() * 16);
    return (character === 'x' ? random : (random & 0x3) | 0x8).toString(16);
  });
}

export async function searchPeople(query: string, excludeUserId?: string): Promise<PersonResult[]> {
  const term = query.trim().replace(/[%_,]/g, ' ').slice(0, 50);
  if (term.length < 2) return [];
  let request = supabase.from('profiles').select('id,username,display_name,avatar_url')
    .or('username.ilike.%' + term + '%,display_name.ilike.%' + term + '%')
    .order('display_name').limit(20);
  if (excludeUserId) request = request.neq('id', excludeUserId);
  const { data, error } = await request;
  if (error) throw error;
  return (data ?? []).map(row => ({ id: row.id, username: row.username, displayName: row.display_name, avatarUrl: row.avatar_url }));
}

export async function createConversation(kind: 'direct' | 'group', participantIds: string[], title?: string) {
  const { data, error } = await supabase.rpc('create_conversation', {
    p_kind: kind, p_participant_ids: participantIds, p_title: title ?? null,
  });
  if (error) throw error;
  if (typeof data !== 'string') throw new Error('The conversation could not be created.');
  return data;
}

export async function loadConversations(userId: string): Promise<ConversationSummary[]> {
  const { data, error } = await supabase.from('conversation_members')
    .select('conversation_id,role,last_read_at,pinned_at,conversations!inner(id,kind,title,created_at,last_message_at,updated_at)')
    .eq('user_id', userId).is('archived_at', null).limit(100);
  if (error) throw error;
  const memberships = (data ?? []) as unknown as MemberRow[];
  const ids = memberships.map(row => row.conversation_id);
  if (!ids.length) return [];
  const [membersResult, inboxResult] = await Promise.all([
    supabase.from('conversation_members').select('conversation_id,user_id').in('conversation_id', ids),
    supabase.rpc('get_conversation_inbox_summaries'),
  ]);
  if (membersResult.error) throw membersResult.error;
  if (inboxResult.error) throw inboxResult.error;
  const profileIds = [...new Set((membersResult.data ?? []).map(row => row.user_id).filter(id => id !== userId))];
  const profilesResult = profileIds.length
    ? await supabase.from('profiles').select('id,display_name,username,avatar_url').in('id', profileIds)
    : { data: [], error: null };
  if (profilesResult.error) throw profilesResult.error;
  const [blocksResult, mutesResult] = await Promise.all([
    supabase.from('user_blocks').select('blocked_id').eq('blocker_id', userId),
    supabase.from('user_mutes').select('muted_id').eq('muter_id', userId),
  ]);
  if (blocksResult.error) throw blocksResult.error;
  if (mutesResult.error) throw mutesResult.error;
  const excludedUsers = new Set([
    ...(blocksResult.data ?? []).map(row => row.blocked_id),
    ...(mutesResult.data ?? []).map(row => row.muted_id),
  ]);
  const profileMap = new Map((profilesResult.data ?? []).map(profile => [profile.id, profile]));
  const membersByConversation = new Map<string, Array<{ id: string; name: string; avatarUrl: string | null }>>();
  for (const row of membersResult.data ?? []) {
    const profile = profileMap.get(row.user_id);
    if (!profile) continue;
    const list = membersByConversation.get(row.conversation_id) ?? [];
    list.push({ id: profile.id, name: profile.display_name || profile.username, avatarUrl: profile.avatar_url });
    membersByConversation.set(row.conversation_id, list);
  }
  type InboxSummaryRow = {
    conversation_id: string;
    unread_count: number | string;
    latest_message_body: string | null;
    latest_message_type: string | null;
    latest_message_at: string | null;
  };
  const inboxSummaries = new Map<string, InboxSummaryRow>(
    (inboxResult.data ?? []).map((row: InboxSummaryRow) => [row.conversation_id, row] as [string, InboxSummaryRow])
  );
  return memberships.filter(row => row.conversations).map((membership, index) => {
    const conversation = membership.conversations!;
    const allMembers = membersByConversation.get(conversation.id) ?? [];
    const members = allMembers.filter(member => !excludedUsers.has(member.id));
    if (conversation.kind === 'direct' && allMembers.some(member => excludedUsers.has(member.id))) return null;
    const latest = inboxSummaries.get(conversation.id);
    const directPerson = members[0];
    const title = conversation.kind === 'group' ? conversation.title ?? 'Group conversation' : directPerson?.name ?? 'LOOP member';
    const preview = latest?.latest_message_type ? (latest.latest_message_type === 'image' ? 'Photo' : latest.latest_message_type === 'audio' ? 'Voice message' : latest.latest_message_body || 'Message deleted') : 'No messages yet';
    return {
      id: conversation.id, kind: conversation.kind, title,
      subtitle: conversation.kind === 'group' ? (members.length + 1) + ' members' : 'Direct message',
      avatarUrl: conversation.kind === 'direct' ? directPerson?.avatarUrl ?? null : null,
      lastMessage: preview, lastMessageAt: latest?.latest_message_at ?? conversation.created_at,
      unreadCount: Number(latest?.unread_count ?? 0), pinned: !!membership.pinned_at, members,
    };
  }).filter((item): item is ConversationSummary => item !== null).sort((a, b) => Number(b.pinned) - Number(a.pinned) || new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime());
}

export async function loadMessages(
  conversationId: string,
  before?: { createdAt: string; id: string },
  pageSize = 50
): Promise<ChatMessage[]> {
  let request = supabase.from('messages')
    .select('id,conversation_id,client_message_id,sender_id,body,message_type,media,reply_to_id,created_at,edited_at,deleted_at')
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(Math.max(1, Math.min(pageSize, 100)));
  if (before) {
    request = request.or(
      `created_at.lt.${before.createdAt},and(created_at.eq.${before.createdAt},id.lt.${before.id})`
    );
  }
  const { data, error } = await request;
  if (error) throw error;
  const rows = data ?? [];
  const senderIds = [...new Set(rows.map(row => row.sender_id))];
  const profiles = senderIds.length
    ? await supabase.from('profiles').select('id,display_name,avatar_url').in('id', senderIds)
    : { data: [], error: null };
  if (profiles.error) throw profiles.error;
  const profileMap = new Map((profiles.data ?? []).map(profile => [profile.id, profile]));
  const userId = (await supabase.auth.getUser()).data.user?.id ?? '';
  const messageIds = rows.map(row => row.id);
  const receipts = messageIds.length
    ? await supabase.from('message_receipts').select('message_id,read_at').not('read_at','is',null).in('message_id', messageIds)
    : { data: [], error: null };
  if (receipts.error) throw receipts.error;
  const receiptMap = new Map<string, string>();
  for (const receipt of receipts.data ?? []) {
    if (receipt.read_at) receiptMap.set(receipt.message_id, receipt.read_at);
  }
  return rows.reverse().map(row => ({
    id: row.id, conversationId: row.conversation_id, clientMessageId: row.client_message_id,
    senderId: row.sender_id, senderName: profileMap.get(row.sender_id)?.display_name ?? 'LOOP member',
    senderAvatar: profileMap.get(row.sender_id)?.avatar_url ?? null, body: row.body,
    type: row.message_type as ChatMessage['type'], media: Array.isArray(row.media) ? row.media : [],
    replyToId: row.reply_to_id, createdAt: row.created_at, editedAt: row.edited_at,
    deletedAt: row.deleted_at, status: 'sent', readAt: receiptMap.get(row.id) ?? null,
  }));
}

export async function sendMessage(input: {
  conversationId: string; body: string; type?: MessageType;
  media?: ChatMessage['media']; replyToId?: string | null; clientMessageId?: string;
}): Promise<ChatMessage> {
  const user = (await supabase.auth.getUser()).data.user;
  if (!user) throw new Error('Sign in to send messages.');
  const clientMessageId = input.clientMessageId ?? createClientMessageId();
  const { data, error } = await supabase.rpc('send_message', {
    p_conversation_id: input.conversationId, p_client_message_id: clientMessageId,
    p_body: input.body, p_message_type: input.type ?? 'text',
    p_media: input.media ?? [], p_reply_to_id: input.replyToId ?? null,
  });
  if (error) throw error;
  void dispatchPushForEvent('message','conversation',input.conversationId);
  const row = data as any;
  return {
    id: row.id, conversationId: row.conversation_id, clientMessageId: row.client_message_id,
    senderId: row.sender_id, senderName: 'You', senderAvatar: null, body: row.body,
    type: row.message_type as ChatMessage['type'], media: row.media ?? [],
    replyToId: row.reply_to_id, createdAt: row.created_at, editedAt: row.edited_at,
    deletedAt: row.deleted_at, status: 'sent', readAt: null,
  };
}

export async function flushQueuedMessages(userId: string, conversationId?: string): Promise<{ sent: number; remaining: number }> {
  const queued = await listQueuedMessages(userId, conversationId);
  let sent = 0;
  for (const item of queued) {
    try {
      const payload = JSON.parse(item.payload) as {
        body?: string; type?: MessageType; media?: ChatMessage['media']; replyToId?: string | null;
      };
      await sendMessage({
        conversationId: item.conversation_id,
        body: payload.body ?? '',
        type: payload.type ?? 'text',
        media: payload.media ?? [],
        replyToId: payload.replyToId ?? null,
        clientMessageId: item.client_message_id,
      });
      await removeQueuedMessage(item.client_message_id);
      sent += 1;
    } catch (error) {
      await updateQueuedMessageFailure(item.client_message_id, error instanceof Error ? error.message : 'Retry failed');
    }
  }
  const remaining = (await listQueuedMessages(userId, conversationId)).length;
  return { sent, remaining };
}

export async function editMessage(messageId: string, body: string): Promise<void> {
  const user = (await supabase.auth.getUser()).data.user;
  if (!user) throw new Error('Sign in to edit messages.');
  const cleanBody = body.trim();
  if (!cleanBody) throw new Error('A message cannot be empty.');
  const { data, error } = await supabase.from('messages')
    .update({ body: cleanBody, edited_at: new Date().toISOString() })
    .eq('id', messageId).eq('sender_id', user.id).is('deleted_at', null)
    .select('id').maybeSingle();
  if (error) throw error;
  if (!data) throw new Error('Message not found or you no longer have permission to edit it.');
}

export async function deleteMessage(messageId: string): Promise<void> {
  const user = (await supabase.auth.getUser()).data.user;
  if (!user) throw new Error('Sign in to delete messages.');
  const { data, error } = await supabase.from('messages')
    .update({ body: '', media: [], message_type: 'text', deleted_at: new Date().toISOString() })
    .eq('id', messageId).eq('sender_id', user.id).is('deleted_at', null)
    .select('id').maybeSingle();
  if (error) throw error;
  if (!data) throw new Error('Message not found or you no longer have permission to delete it.');
}

export async function markConversationRead(conversationId: string) {
  const { error } = await supabase.rpc('mark_conversation_read', {
    p_conversation_id: conversationId,
  });
  if (error) throw error;
}

export function subscribeToConversation(conversationId: string, onMessage: (message: ChatMessage) => void, onTyping?: (userIds: string[]) => void) {
  const channel = supabase.channel('loop-conversation-' + conversationId);
  channel.on('postgres_changes', {
    event: '*', schema: 'public', table: 'messages', filter: 'conversation_id=eq.' + conversationId,
  }, async payload => {
    const row = payload.new as any;
    const { data: profile } = await supabase.from('profiles').select('display_name,avatar_url').eq('id', row.sender_id).maybeSingle();
    onMessage({
      id: row.id, conversationId: row.conversation_id, clientMessageId: row.client_message_id,
      senderId: row.sender_id, senderName: profile?.display_name ?? 'LOOP member', senderAvatar: profile?.avatar_url ?? null,
      body: row.body, type: row.message_type as ChatMessage['type'], media: row.media ?? [],
      replyToId: row.reply_to_id, createdAt: row.created_at, editedAt: row.edited_at,
      deletedAt: row.deleted_at, status: 'sent', readAt: null,
    });
  });
  channel.on('postgres_changes', {
    event: '*', schema: 'public', table: 'typing_states', filter: 'conversation_id=eq.' + conversationId,
  }, async () => {
    const { data } = await supabase.from('typing_states').select('user_id')
      .eq('conversation_id', conversationId).gt('expires_at', new Date().toISOString());
    onTyping?.((data ?? []).map(row => row.user_id));
  });
  channel.subscribe();
  return () => { void supabase.removeChannel(channel); };
}

export async function setTypingState(conversationId: string, userId: string, typing: boolean) {
  if (typing) {
    const { error } = await supabase.from('typing_states').upsert({
      conversation_id: conversationId, user_id: userId,
      expires_at: new Date(Date.now() + 5000).toISOString(),
    });
    if (error) throw error;
  } else {
    const { error } = await supabase.from('typing_states').delete().eq('conversation_id', conversationId).eq('user_id', userId);
    if (error) throw error;
  }
}

export function subscribeToInbox(onChange: () => void) {
  const channel = supabase.channel('loop-inbox')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'conversations' }, onChange)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, onChange)
    .subscribe();
  return () => { void supabase.removeChannel(channel); };
}

export async function setConversationPinned(conversationId: string, pinned: boolean) {
  const { data: user } = await supabase.auth.getUser();
  if (!user.user) throw new Error('Sign in to pin conversations.');
  const { error } = await supabase.from('conversation_members').update({
    pinned_at: pinned ? new Date().toISOString() : null,
  }).eq('conversation_id',conversationId).eq('user_id',user.user.id);
  if (error) throw error;
}
