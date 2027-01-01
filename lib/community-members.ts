import { supabase } from './supabase';

export type CommunityMemberRole = 'owner' | 'moderator' | 'member';
export type CommunityMemberEntry = {
  user_id: string;
  display_name: string | null;
  username: string | null;
  avatar_url: string | null;
  member_role: CommunityMemberRole;
  joined_at: string;
};

export async function loadCommunityMemberDirectory(communityId: string): Promise<CommunityMemberEntry[]> {
  const { data, error } = await supabase.rpc('get_community_member_directory', {
    p_community_id: communityId,
    p_limit: 100,
  });
  if (error) throw error;
  return (data ?? []) as CommunityMemberEntry[];
}

export async function setCommunityMemberRole(
  communityId: string,
  userId: string,
  role: 'member' | 'moderator'
) {
  const { data, error } = await supabase.rpc('set_community_member_role', {
    p_community_id: communityId,
    p_user_id: userId,
    p_role: role,
  });
  if (error) throw error;
  return data as 'member' | 'moderator';
}

export async function manageCommunityMember(
  communityId: string,
  userId: string,
  action: 'remove' | 'ban'
) {
  const { data, error } = await supabase.rpc('manage_community_member', {
    p_community_id: communityId,
    p_user_id: userId,
    p_action: action,
  });
  if (error) throw error;
  return data as 'remove' | 'ban';
}
