import { supabase } from './supabase';

export type CommunityReportDecision = 'reviewing' | 'resolved' | 'dismissed';

export type CommunityReport = {
  report_id: string;
  target_type: 'post' | 'comment';
  target_id: string;
  reason: string;
  details: string;
  report_status: 'open' | 'reviewing';
  created_at: string;
  content_preview: string;
};

export async function loadCommunityReportQueue(communityId: string, limit = 30): Promise<CommunityReport[]> {
  const { data, error } = await supabase.rpc('get_community_report_queue', {
    p_community_id: communityId,
    p_limit: Math.min(Math.max(limit, 1), 50),
    p_before: null,
  });
  if (error) throw error;
  return (data ?? []) as CommunityReport[];
}

export async function reviewCommunityReport(
  communityId: string,
  reportId: string,
  decision: CommunityReportDecision,
  note = ''
) {
  const { data, error } = await supabase.rpc('review_community_content_report', {
    p_community_id: communityId,
    p_report_id: reportId,
    p_decision: decision,
    p_note: note.trim().slice(0, 1000),
  });
  if (error) throw error;
  return data as CommunityReportDecision;
}
