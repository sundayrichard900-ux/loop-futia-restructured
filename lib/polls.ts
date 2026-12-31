import { supabase } from './supabase';
export type PollOption = { id: string; label: string; votes: number; selected: boolean };
export type PostPoll = { postId: string; question: string; endsAt: string | null; totalVotes: number; votedOptionId: string | null; options: PollOption[]; closed: boolean };
export async function loadPolls(postIds: string[]): Promise<Record<string, PostPoll>> {
  if (!postIds.length) return {};
  const { data: polls, error: pollError } = await supabase.from('post_polls').select('post_id,question,ends_at').in('post_id', postIds);
  if (pollError) throw pollError;
  if (!polls?.length) return {};
  const ids = polls.map(poll => poll.post_id);
  const [optionsResult, votesResult, userResult] = await Promise.all([
    supabase.from('poll_options').select('id,post_id,label,position').in('post_id', ids).order('position'),
    supabase.from('poll_votes').select('post_id,option_id,user_id').in('post_id', ids),
    supabase.auth.getUser(),
  ]);
  if (optionsResult.error) throw optionsResult.error;
  if (votesResult.error) throw votesResult.error;
  const userId = userResult.data.user?.id;
  const result: Record<string, PostPoll> = {};
  for (const poll of polls) {
    const options = (optionsResult.data ?? []).filter(option => option.post_id === poll.post_id);
    const votes = (votesResult.data ?? []).filter(vote => vote.post_id === poll.post_id);
    const selected = votes.find(vote => vote.user_id === userId)?.option_id ?? null;
    result[poll.post_id] = {
      postId: poll.post_id, question: poll.question, endsAt: poll.ends_at,
      totalVotes: votes.length, votedOptionId: selected,
      closed: !!poll.ends_at && new Date(poll.ends_at).getTime() <= Date.now(),
      options: options.map(option => ({
        id: option.id, label: option.label,
        votes: votes.filter(vote => vote.option_id === option.id).length,
        selected: selected === option.id,
      })),
    };
  }
  return result;
}
export async function voteOnPoll(postId: string, optionId: string) {
  const { error } = await supabase.rpc('vote_on_poll', { p_post_id: postId, p_option_id: optionId });
  if (error) throw error;
}
