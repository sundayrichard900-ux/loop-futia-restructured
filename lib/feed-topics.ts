import { supabase } from './supabase';

export type FeedTopicDirection = 'more' | 'less';
export type FeedTopic = {
  id: string;
  term: string;
  direction: FeedTopicDirection;
  expiresAt: string;
};

export async function loadFeedTopics(userId: string): Promise<FeedTopic[]> {
  if (!userId) return [];
  const { data, error } = await supabase
    .from('user_feed_topics')
    .select('id,term,direction,expires_at')
    .eq('user_id', userId)
    .gt('expires_at', new Date().toISOString())
    .order('expires_at', { ascending: true });
  if (error) throw error;
  return (data ?? []).map(row => ({
    id: row.id,
    term: row.term,
    direction: row.direction as FeedTopicDirection,
    expiresAt: row.expires_at,
  }));
}

export async function saveFeedTopic(
  userId: string,
  term: string,
  direction: FeedTopicDirection,
  durationDays: 1 | 3 | 7
): Promise<void> {
  const cleanTerm = term.trim().replace(/^#/, '').slice(0, 50);
  if (!userId) throw new Error('Sign in to tune your feed.');
  if (cleanTerm.length < 2) throw new Error('Enter a topic with at least two characters.');
  const expiresAt = new Date(Date.now() + durationDays * 24 * 60 * 60 * 1000).toISOString();
  const { error } = await supabase.from('user_feed_topics').upsert({
    user_id: userId,
    term: cleanTerm,
    direction,
    expires_at: expiresAt,
  }, { onConflict: 'user_id,term,direction' });
  if (error) throw error;
}

export async function removeFeedTopic(userId: string, topicId: string): Promise<void> {
  if (!userId) throw new Error('Sign in to manage your feed.');
  const { error } = await supabase.from('user_feed_topics')
    .delete().eq('id', topicId).eq('user_id', userId);
  if (error) throw error;
}
