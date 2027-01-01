import { supabase } from './supabase';

export type ContentReportReason =
  | 'spam'
  | 'harassment'
  | 'hate'
  | 'violence'
  | 'sexual_content'
  | 'misinformation'
  | 'impersonation'
  | 'other';

export type ContentReportTarget = 'post' | 'comment' | 'profile' | 'community';

export async function submitContentReport(
  reporterId: string,
  targetType: ContentReportTarget,
  targetId: string,
  reason: ContentReportReason,
  details = ''
) {
  if (!reporterId) throw new Error('Sign in to submit a report.');
  if (!targetId) throw new Error('The reported item is unavailable.');

  const { error } = await supabase.rpc('submit_content_report', {
    p_target_type: targetType,
    p_target_id: targetId,
    p_reason: reason,
    p_details: details.trim().slice(0, 1000),
  });

  if (error?.code === '23505') {
    throw new Error('You have already reported this item.');
  }
  if (error) throw error;
}
