import { supabase } from './supabase';
export type PollOption = { id: string; label: string; votes: number; selected: boolean };
export type PostPoll = { postId: string; question: string; endsAt: string | null; totalVotes: number; votedOptionId: string | null; options: PollOption[]; closed: boolean };
export async function loadPolls(postIds: string[]): Promise<Record<string, PostPoll>> {
  if (!postIds.length) return {};
  const { data, error } = await supabase.rpc('get_poll_results', { p_post_ids: postIds });
  if (error) throw error;
  const result: Record<string, PostPoll> = {};
  for (const row of data ?? []) {
    const poll = result[row.post_id] ?? {
      postId: row.post_id, question: row.question, endsAt: row.ends_at,
      totalVotes: 0, votedOptionId: row.viewer_option_id ?? null,
      options: [], closed: !!row.ends_at && new Date(row.ends_at).getTime() <= Date.now(),
    };
    poll.totalVotes += Number(row.vote_count);
    poll.options.push({
      id: row.option_id, label: row.option_label,
      votes: Number(row.vote_count), selected: row.viewer_option_id === row.option_id,
    });
    result[row.post_id] = poll;
  }
  return result;
}
export async function voteOnPoll(postId: string, optionId: string) {
  const { error } = await supabase.rpc('vote_on_poll', { p_post_id: postId, p_option_id: optionId });
  if (error) throw error;
}

export async function voteOnCommunityPoll(postId: string, optionId: string) {
  const { error } = await supabase.rpc('vote_on_community_poll', {
    p_post_id: postId,
    p_option_id: optionId,
  });
  if (error) throw error;
}
