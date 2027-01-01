import { supabase } from './supabase';

export async function getCommunityConversation(communityId: string): Promise<string> {
  const { data, error } = await supabase.rpc('get_community_conversation', {
    p_community_id: communityId,
  });
  if (error) throw error;
  return data as string;
}
