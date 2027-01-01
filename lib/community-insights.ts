import { supabase } from './supabase';

export type CommunityDailyActivity = { date: string; posts: number; comments: number };
export type CommunityInsights = {
  period_days: number;
  member_count: number;
  new_members: number;
  posts: number;
  comments: number;
  likes: number;
  upcoming_events: number;
  going_rsvps: number;
  daily_activity: CommunityDailyActivity[];
};

export async function loadCommunityInsights(
  communityId: string,
  days: 7 | 30 | 90 = 30
): Promise<CommunityInsights> {
  const { data, error } = await supabase.rpc('get_community_insights', {
    p_community_id: communityId,
    p_days: days,
  });
  if (error) throw error;
  return data as CommunityInsights;
}
