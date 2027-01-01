import { dispatchPushForEvent } from './notifications';
import { supabase } from './supabase';
export type CommunityPrivacy = 'open' | 'private';
export type CommunityMembershipStatus = 'pending' | 'active' | 'declined' | 'banned';
export type Community = {
  id: string; slug: string; name: string; description: string; category: string;
  privacy: CommunityPrivacy; createdBy: string; createdAt: string; memberCount: number;
  membership: CommunityMembershipStatus | null; role: 'owner' | 'moderator' | 'member' | null;
};
export async function loadCommunities(userId: string, search = ''): Promise<Community[]> {
  let request = supabase.from('communities').select('id,slug,name,description,category,privacy,created_by,created_at')
    .order('created_at', { ascending: false }).limit(100);
  const term = search.trim().replace(/[%_,]/g, ' ').slice(0, 50);
  if (term) request = request.or('name.ilike.%' + term + '%,description.ilike.%' + term + '%,category.ilike.%' + term + '%');
  const { data, error } = await request;
  if (error) throw error;
  const ids = (data ?? []).map(row => row.id);
  if (!ids.length) return [];
  const [membershipResult, countResult] = await Promise.all([
    supabase.from('community_members').select('community_id,status,role').eq('user_id', userId).in('community_id', ids),
    supabase.rpc('get_community_member_counts', { p_community_ids: ids }),
  ]);
  if (membershipResult.error) throw membershipResult.error;
  if (countResult.error) throw countResult.error;
  const memberships = new Map((membershipResult.data ?? []).map(row => [row.community_id, row]));
  const counts = new Map<string, number>();
  for (const row of countResult.data ?? []) counts.set(row.community_id, Number(row.member_count));
  return (data ?? []).map(row => {
    const membership = memberships.get(row.id);
    return {
      id: row.id, slug: row.slug, name: row.name, description: row.description,
      category: row.category, privacy: row.privacy, createdBy: row.created_by,
      createdAt: row.created_at, memberCount: counts.get(row.id) ?? 0,
      membership: (membership?.status as CommunityMembershipStatus | undefined) ?? null,
      role: (membership?.role as Community['role']) ?? null,
    };
  });
}
export async function createCommunity(input: { name: string; description: string; category: string; privacy: CommunityPrivacy }) {
  const { data, error } = await supabase.rpc('create_community', {
    p_name: input.name.trim(), p_description: input.description.trim(), p_category: input.category, p_privacy: input.privacy,
  });
  if (error) throw error;
  return data as string;
}
export async function joinCommunity(communityId: string, privacy: CommunityPrivacy) {
  const { data, error } = await supabase.rpc(privacy === 'open' ? 'join_open_community' : 'request_community_membership', { p_community_id: communityId });
  if (error) throw error;
  if (data === 'pending') void dispatchPushForEvent('community_request','community',communityId);
  return data as 'joined' | 'pending';
}
export async function leaveCommunity(communityId: string) {
  const { error } = await supabase.rpc('leave_community', { p_community_id: communityId });
  if (error) throw error;
}
export async function reviewCommunityRequest(communityId: string, userId: string, decision: 'active' | 'declined' | 'banned') {
  const { error } = await supabase.rpc('review_community_membership', { p_community_id: communityId, p_user_id: userId, p_decision: decision });
  if (error) throw error;
  if (decision === 'active') void dispatchPushForEvent('community_join','community',communityId);
}

export type CommunityJoinRequest = {
  userId: string; displayName: string; username: string; avatarUrl: string | null; createdAt: string;
};
export async function loadCommunityRequests(communityId: string): Promise<CommunityJoinRequest[]> {
  const { data, error } = await supabase.from('community_members')
    .select('user_id,created_at,profile:profiles!community_members_user_id_fkey(display_name,username,avatar_url)')
    .eq('community_id', communityId).eq('status', 'pending').order('created_at', { ascending: true });
  if (error) throw error;
  return (data ?? []).map(row => {
    const profile = Array.isArray(row.profile) ? row.profile[0] : row.profile;
    return {
      userId: row.user_id, displayName: profile?.display_name ?? 'LOOP member',
      username: profile?.username ?? '', avatarUrl: profile?.avatar_url ?? null, createdAt: row.created_at,
    };
  });
}
export async function createCommunityInvite(
  communityId: string,
  maxUses: number | null = null,
  expiresAt: string | null = null
) {
  const { data, error } = await supabase.rpc('create_community_invite', {
    p_community_id: communityId, p_max_uses: maxUses, p_expires_at: expiresAt,
  });
  if (error) throw error;
  return data as string;
}

export type CommunityInvite = {
  id: string;
  createdBy: string;
  maxUses: number | null;
  uses: number;
  expiresAt: string | null;
  isExpired: boolean;
  createdAt: string;
};

export async function loadCommunityInvites(communityId: string): Promise<CommunityInvite[]> {
  const { data, error } = await supabase.from('community_invites')
    .select('id,created_by,max_uses,uses,expires_at,created_at')
    .eq('community_id', communityId)
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) throw error;
  return (data ?? []).map(row => ({
    id: row.id,
    createdBy: row.created_by,
    maxUses: row.max_uses,
    uses: row.uses,
    expiresAt: row.expires_at,
    isExpired: !!row.expires_at && new Date(row.expires_at).getTime() <= Date.now(),
    createdAt: row.created_at,
  }));
}

export async function revokeCommunityInvite(inviteId: string) {
  const { error } = await supabase.rpc('revoke_community_invite', { p_invite_id: inviteId });
  if (error) throw error;
}
export async function redeemCommunityInvite(token: string) {
  const { data, error } = await supabase.rpc('redeem_community_invite', { p_token: token });
  if (error) throw error;
  return data as string;
}

export type ProfileCommunity = { id: string; name: string; description: string; privacy: CommunityPrivacy; category: string };
export async function loadProfileCommunities(userId: string): Promise<ProfileCommunity[]> {
  const { data, error } = await supabase.from('community_members')
    .select('communities!inner(id,name,description,privacy,category)')
    .eq('user_id', userId).eq('status','active').limit(50);
  if (error) throw error;
  return (data ?? []).map(row => {
    const community = Array.isArray(row.communities) ? row.communities[0] : row.communities;
    return community ? { id: community.id, name: community.name, description: community.description, privacy: community.privacy, category: community.category } : null;
  }).filter((item): item is ProfileCommunity => !!item);
}



export async function updateCommunityDetails(
  communityId: string,
  input: { name: string; description: string; category: string }
) {
  const { error } = await supabase.rpc('update_community_details', {
    p_community_id: communityId,
    p_name: input.name.trim(),
    p_description: input.description.trim(),
    p_category: input.category.trim(),
  });
  if (error) throw error;
}
