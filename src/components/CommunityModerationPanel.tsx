import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import {
  loadCommunityReportQueue,
  reviewCommunityReport,
  type CommunityReport,
  type CommunityReportDecision,
} from '../../lib/community-moderation';

type PanelColors = {
  background: string;
  surface: string;
  text: string;
  muted: string;
  border: string;
  primaryAction: string;
};

type Props = {
  communityId: string;
  colors: PanelColors;
  onClose: () => void;
};

const REASONS: Record<string, string> = {
  spam: 'Spam',
  harassment: 'Harassment',
  hate: 'Hate or abuse',
  violence: 'Violence',
  sexual_content: 'Sexual content',
  misinformation: 'Misinformation',
  impersonation: 'Impersonation',
  other: 'Other',
};

export function CommunityModerationPanel({ communityId, colors, onClose }: Props) {
  const [reports, setReports] = useState<CommunityReport[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyReportId, setBusyReportId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const refresh = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setReports(await loadCommunityReportQueue(communityId));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The moderation queue could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, [communityId]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => { void refresh(); });
    return () => cancelAnimationFrame(frame);
  }, [refresh]);

  const decide = async (report: CommunityReport, decision: CommunityReportDecision) => {
    if (busyReportId) return;
    setBusyReportId(report.report_id);
    setError('');
    setNotice('');
    try {
      await reviewCommunityReport(communityId, report.report_id, decision);
      setNotice(decision === 'reviewing' ? 'Report moved into review.' : `Report ${decision}.`);
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The moderation decision could not be saved.');
    } finally {
      setBusyReportId(null);
    }
  };

  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <View>
          <Text style={{ color: colors.text, fontSize: 16, fontWeight: '800' }}>Community moderation</Text>
          <Text style={{ color: colors.muted, fontSize: 11, marginTop: 3 }}>Reports for this community only</Text>
        </View>
        <Pressable onPress={onClose} style={{ paddingVertical: 7, paddingHorizontal: 10 }}>
          <Text style={{ color: colors.primaryAction, fontSize: 12, fontWeight: '800' }}>Back</Text>
        </Pressable>
      </View>
      {error ? <Text accessibilityRole="alert" style={{ color: '#D94848', fontSize: 12 }}>{error}</Text> : null}
      {notice ? <Text accessibilityRole="status" style={{ color: colors.primaryAction, fontSize: 12 }}>{notice}</Text> : null}
      {loading ? <ActivityIndicator color={colors.primaryAction} style={{ marginTop: 18 }} /> : null}
      {!loading && reports.length === 0 ? (
        <View style={{ paddingVertical: 32, alignItems: 'center' }}>
          <Text style={{ color: colors.text, fontSize: 13, fontWeight: '700' }}>No open reports</Text>
          <Text style={{ color: colors.muted, fontSize: 11, marginTop: 5 }}>New community reports will appear here.</Text>
        </View>
      ) : null}
      {reports.map(report => (
        <View key={report.report_id} style={{ padding: 13, borderRadius: 12, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, gap: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <Text style={{ color: colors.text, fontSize: 12, fontWeight: '800' }}>
              {report.target_type === 'post' ? 'Discussion report' : 'Comment report'} · {REASONS[report.reason] ?? report.reason}
            </Text>
            <Text style={{ color: colors.muted, fontSize: 10 }}>{report.report_status}</Text>
          </View>
          {report.content_preview ? <Text style={{ color: colors.text, fontSize: 12, lineHeight: 18 }}>{report.content_preview}</Text> : null}
          {report.details ? <Text style={{ color: colors.muted, fontSize: 11, lineHeight: 16 }}>Report details: {report.details}</Text> : null}
          <Text style={{ color: colors.muted, fontSize: 10 }}>{new Date(report.created_at).toLocaleString()}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {report.report_status === 'open' ? (
              <Pressable onPress={() => void decide(report, 'reviewing')} disabled={busyReportId === report.report_id}
                style={{ paddingHorizontal: 10, paddingVertical: 8, borderRadius: 8, backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border }}>
                <Text style={{ color: colors.text, fontSize: 11, fontWeight: '700' }}>Start review</Text>
              </Pressable>
            ) : null}
            <Pressable onPress={() => void decide(report, 'resolved')} disabled={busyReportId === report.report_id}
              style={{ paddingHorizontal: 10, paddingVertical: 8, borderRadius: 8, backgroundColor: colors.primaryAction, opacity: busyReportId === report.report_id ? 0.55 : 1 }}>
              <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '800' }}>Resolve</Text>
            </Pressable>
            <Pressable onPress={() => void decide(report, 'dismissed')} disabled={busyReportId === report.report_id}
              style={{ paddingHorizontal: 10, paddingVertical: 8, borderRadius: 8, borderWidth: 1, borderColor: colors.border, opacity: busyReportId === report.report_id ? 0.55 : 1 }}>
              <Text style={{ color: colors.muted, fontSize: 11, fontWeight: '700' }}>Dismiss</Text>
            </Pressable>
            {busyReportId === report.report_id ? <ActivityIndicator size="small" color={colors.primaryAction} /> : null}
          </View>
        </View>
      ))}
    </View>
  );
}
