import { dispatchPushForEvent } from './notifications';
import { supabase } from './supabase';
export type ReportTarget = 'post' | 'comment' | 'profile' | 'message' | 'community';
export type ReportReason = 'spam' | 'harassment' | 'hate' | 'violence' | 'sexual_content' | 'misinformation' | 'impersonation' | 'other';
export async function savePost(postId: string, saved: boolean) {
  const user = (await supabase.auth.getUser()).data.user;
  if (!user) throw new Error('Sign in to save posts.');
  const request = saved
    ? supabase.from('post_bookmarks').upsert({ post_id: postId, user_id: user.id }, { onConflict: 'post_id,user_id' })
    : supabase.from('post_bookmarks').delete().eq('post_id', postId).eq('user_id', user.id);
  const { error } = await request;
  if (error) throw error;
}
export async function loadSavedPostIds() {
  const user = (await supabase.auth.getUser()).data.user;
  if (!user) return new Set<string>();
  const { data, error } = await supabase.from('post_bookmarks').select('post_id').eq('user_id', user.id).limit(500);
  if (error) throw error;
  return new Set((data ?? []).map(row => row.post_id));
}
export async function repostPost(postId: string, quote = '') {
  const user = (await supabase.auth.getUser()).data.user;
  if (!user) throw new Error('Sign in to repost.');
  const { data, error } = await supabase.rpc('repost_post', { p_post_id: postId, p_quote: quote.trim().slice(0, 1000) });
  if (error) throw error;
  if (data) void dispatchPushForEvent('repost','post',postId);
}
export async function reportContent(input: { targetType: ReportTarget; targetId: string; reason: ReportReason; details?: string }) {
  const user = (await supabase.auth.getUser()).data.user;
  if (!user) throw new Error('Sign in to submit a report.');
  const { error } = await supabase.from('content_reports').insert({
    reporter_id: user.id, target_type: input.targetType, target_id: input.targetId,
    reason: input.reason, details: (input.details ?? '').slice(0, 1000),
  });
  if (error?.code === '23505') return;
  if (error) throw error;
}
export async function setBlocked(userId: string, blocked: boolean) {
  const user = (await supabase.auth.getUser()).data.user;
  if (!user) throw new Error('Sign in to manage blocked accounts.');
  const request = blocked
    ? supabase.from('user_blocks').upsert({ blocker_id: user.id, blocked_id: userId }, { onConflict: 'blocker_id,blocked_id' })
    : supabase.from('user_blocks').delete().eq('blocker_id', user.id).eq('blocked_id', userId);
  const { error } = await request;
  if (error) throw error;
}
export async function setMuted(userId: string, muted: boolean) {
  const user = (await supabase.auth.getUser()).data.user;
  if (!user) throw new Error('Sign in to manage muted accounts.');
  const request = muted
    ? supabase.from('user_mutes').upsert({ muter_id: user.id, muted_id: userId }, { onConflict: 'muter_id,muted_id' })
    : supabase.from('user_mutes').delete().eq('muter_id', user.id).eq('muted_id', userId);
  const { error } = await request;
  if (error) throw error;
}
export async function loadMutedUserIds() {
  const user = (await supabase.auth.getUser()).data.user;
  if (!user) return new Set<string>();
  const { data, error } = await supabase.from('user_mutes').select('muted_id').eq('muter_id', user.id);
  if (error) throw error;
  return new Set((data ?? []).map(row => row.muted_id));
}
export async function loadBlockedUserIds() {
  const user = (await supabase.auth.getUser()).data.user;
  if (!user) return new Set<string>();
  const { data, error } = await supabase.from('user_blocks').select('blocked_id').eq('blocker_id', user.id);
  if (error) throw error;
  return new Set((data ?? []).map(row => row.blocked_id));
}


export type SafetyAccount = {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
};

export async function loadSafetyAccounts(): Promise<{ blocked: SafetyAccount[]; muted: SafetyAccount[] }> {
  const user = (await supabase.auth.getUser()).data.user;
  if (!user) throw new Error('Sign in to manage your safety settings.');

  const [blockedResult, mutedResult] = await Promise.all([
    supabase.from('user_blocks')
      .select('blocked_id, profile:profiles!user_blocks_blocked_id_fkey(id,username,display_name,avatar_url)')
      .eq('blocker_id', user.id),
    supabase.from('user_mutes')
      .select('muted_id, profile:profiles!user_mutes_muted_id_fkey(id,username,display_name,avatar_url)')
      .eq('muter_id', user.id),
  ]);

  if (blockedResult.error) throw blockedResult.error;
  if (mutedResult.error) throw mutedResult.error;

  const toAccount = (profile: any): SafetyAccount | null => {
    const value = Array.isArray(profile) ? profile[0] : profile;
    if (!value?.id) return null;
    return {
      id: value.id,
      username: value.username ?? '',
      displayName: value.display_name ?? 'LOOP member',
      avatarUrl: value.avatar_url ?? null,
    };
  };

  return {
    blocked: (blockedResult.data ?? []).map(row => toAccount(row.profile)).filter((item): item is SafetyAccount => !!item),
    muted: (mutedResult.data ?? []).map(row => toAccount(row.profile)).filter((item): item is SafetyAccount => !!item),
  };
}
