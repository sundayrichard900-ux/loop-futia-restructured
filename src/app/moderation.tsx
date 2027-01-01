import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator, Modal, Pressable, RefreshControl, ScrollView,
  StyleSheet, Text, TextInput, View,
} from 'react-native';
import { router } from 'expo-router';
import { ArrowLeft, ShieldCheck, AlertTriangle, CheckCircle2, XCircle, Cpu } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppearance } from '@/contexts/appearance-context';
import { useAuth } from '../../lib/auth';
import { supabase } from '../../lib/supabase';

type ModeratorRole = 'admin' | 'moderator';
type ReportItem = {
  report_id: string;
  report_status: 'open' | 'reviewing';
  report_reason: string;
  report_details: string | null;
  reported_at: string;
  post_id: string;
  post_text: string | null;
  post_tag: string | null;
  post_created_at: string;
};
type Cursor = { beforeCreatedAt: string; beforeId: string };
type QueueResponse = { items: ReportItem[]; nextCursor: Cursor | null };

function readableError(error: unknown, fallback: string) {
  if (error && typeof error === 'object' && 'message' in error &&
      typeof (error as { message?: unknown }).message === 'string') {
    return (error as { message: string }).message;
  }
  return fallback;
}

export default function ModerationScreen() {
  const { colors, fontFamily } = useAppearance();
  const { session } = useAuth();
  const insets = useSafeAreaInsets();
  const [role, setRole] = useState<ModeratorRole | null>(null);
  const [checking, setChecking] = useState(true);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [items, setItems] = useState<ReportItem[]>([]);
  const [nextCursor, setNextCursor] = useState<Cursor | null>(null);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<ReportItem | null>(null);
  const [decision, setDecision] = useState<'resolved' | 'dismissed'>('resolved');
  const [rationale, setRationale] = useState('');
  const [saving, setSaving] = useState(false);
  const [decisionError, setDecisionError] = useState('');

  const loadQueue = useCallback(async (append = false, cursor?: Cursor | null) => {
    setLoading(true);
    setError('');
    try {
      const { data, error: invokeError } = await supabase.functions.invoke<QueueResponse>(
        'loop-moderation-review',
        { body: { action: 'list', limit: 20, ...(cursor ? { beforeCreatedAt: cursor.beforeCreatedAt, beforeId: cursor.beforeId } : {}) } },
      );
      if (invokeError) throw invokeError;
      if (!data || !Array.isArray(data.items)) throw new Error('The review queue returned an invalid response.');
      setItems(current => append ? [...current, ...data.items] : data.items);
      setNextCursor(data.nextCursor ?? null);
    } catch (cause) {
      setError(readableError(cause, 'The review queue could not be loaded.'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const verify = async () => {
      setChecking(true);
      if (!session) {
        setChecking(false);
        return;
      }
      const { data, error: invokeError } = await supabase.functions.invoke<{
        authorized: boolean;
        role?: ModeratorRole;
      }>('loop-ai-moderator-check');
      if (!active) return;
      if (invokeError) {
        setError(readableError(invokeError, 'Platform authorization is currently unavailable.'));
        setChecking(false);
        return;
      }
      if (!data?.authorized || (data.role !== 'admin' && data.role !== 'moderator')) {
        setRole(null);
        setChecking(false);
        return;
      }
      setRole(data.role);
      setChecking(false);
      if (active) await loadQueue();
    };
    void verify();
    return () => { active = false; };
  }, [session?.user.id, loadQueue]);

  const openDecision = (item: ReportItem, nextDecision: 'resolved' | 'dismissed') => {
    setSelected(item);
    setDecision(nextDecision);
    setRationale('');
    setDecisionError('');
  };

  const submitDecision = async () => {
    if (!selected || saving) return;
    const cleanRationale = rationale.trim();
    if (cleanRationale.length < 8 || cleanRationale.length > 500) {
      setDecisionError('Enter an explanation between 8 and 500 characters.');
      return;
    }
    setSaving(true);
    setDecisionError('');
    try {
      const { data, error: invokeError } = await supabase.functions.invoke<{
        recorded: boolean; reportId: string; decision: string;
      }>('loop-moderation-review', {
        body: {
          action: 'decide',
          reportId: selected.report_id,
          decision,
          rationale: cleanRationale,
        },
      });
      if (invokeError) throw invokeError;
      if (!data?.recorded) throw new Error('The moderation decision was not confirmed.');
      setSelected(null);
      setRationale('');
      await loadQueue();
    } catch (cause) {
      setDecisionError(readableError(cause, 'The decision could not be saved. Refresh and try again.'));
    } finally {
      setSaving(false);
    }
  };

  const refresh = () => {
    setRefreshing(true);
    void loadQueue();
  };

  const surface = colors.backgroundElement;
  const text = colors.text;
  const muted = colors.textSecondary;
  const border = colors.border;

  if (checking) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background, paddingTop: insets.top }]}>
        <ActivityIndicator color={colors.primary} />
        <Text style={[styles.muted, { color: muted, fontFamily, marginTop: 12 }]}>Checking platform access…</Text>
      </View>
    );
  }

  if (!role) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background, padding: 26, paddingTop: insets.top + 24 }]}>
        <ShieldCheck size={34} color={colors.primary} />
        <Text style={[styles.heading, { color: text, fontFamily, marginTop: 14 }]}>Platform moderation</Text>
        <Text style={[styles.muted, { color: muted, fontFamily, textAlign: 'center', marginTop: 8 }]}>
          {error || 'This account does not have platform moderator access.'}
        </Text>
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={[styles.primaryButton, { backgroundColor: colors.primaryAction, marginTop: 22 }]}>
          <Text style={[styles.buttonText, { fontFamily }]}>Go back</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.background, paddingTop: insets.top }}>
      <View style={[styles.header, { borderColor: border }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={() => router.back()} style={styles.backButton}>
          <ArrowLeft size={21} color={text} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={[styles.heading, { color: text, fontFamily }]}>Moderation queue</Text>
          <Text style={[styles.small, { color: muted, fontFamily }]}>{role === 'admin' ? 'Platform admin' : 'Platform moderator'} · Public posts only</Text>
        </View>
        {role === "admin" ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Open AI operations" onPress={() => router.push("/ai-operations")} style={styles.backButton}>
            <Cpu size={21} color={colors.primary} />
          </Pressable>
        ) : <ShieldCheck size={22} color={colors.primary} /> }
      </View>

      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: Math.max(insets.bottom, 24) + 24 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.primary} />}
      >
        <View style={[styles.notice, { backgroundColor: colors.primaryTint, borderColor: border }]}>
          <AlertTriangle size={17} color={colors.primary} />
          <Text style={[styles.noticeText, { color: text, fontFamily }]}>
            Review the reported post and report details. Your decision is recorded with your account and explanation. No post is automatically deleted or hidden.
          </Text>
        </View>

        <View style={styles.queueHeading}>
          <View>
            <Text style={[styles.sectionTitle, { color: text, fontFamily }]}>Open reports</Text>
            <Text style={[styles.small, { color: muted, fontFamily }]}>{items.length} shown</Text>
          </View>
          <Pressable accessibilityRole="button" onPress={refresh} disabled={loading} style={[styles.outlineButton, { borderColor: border }]}>
            <Text style={[styles.outlineButtonText, { color: colors.primary, fontFamily }]}>Refresh</Text>
          </Pressable>
        </View>

        {error ? (
          <View style={[styles.errorBox, { borderColor: colors.danger }]}>
            <Text style={[styles.errorText, { color: colors.danger, fontFamily }]}>{error}</Text>
            <Pressable onPress={refresh} accessibilityRole="button" style={{ paddingVertical: 8 }}>
              <Text style={[styles.outlineButtonText, { color: colors.primary, fontFamily }]}>Try again</Text>
            </Pressable>
          </View>
        ) : null}

        {loading && items.length === 0 ? <ActivityIndicator color={colors.primary} style={{ marginTop: 30 }} /> : null}

        {!loading && !error && items.length === 0 ? (
          <View style={[styles.empty, { backgroundColor: surface, borderColor: border }]}>
            <CheckCircle2 size={28} color={colors.success} />
            <Text style={[styles.cardTitle, { color: text, fontFamily, marginTop: 12 }]}>No open reports</Text>
            <Text style={[styles.small, { color: muted, fontFamily, textAlign: 'center', marginTop: 5 }]}>New reports about public posts will appear here.</Text>
          </View>
        ) : null}

        {items.map(item => (
          <View key={item.report_id} style={[styles.card, { backgroundColor: surface, borderColor: border }]}>
            <View style={styles.cardTop}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.reportLabel, { color: colors.warning, fontFamily }]}>{item.report_reason.replace(/_/g, ' ').toUpperCase()}</Text>
                <Text style={[styles.small, { color: muted, fontFamily, marginTop: 4 }]}>
                  Reported {new Date(item.reported_at).toLocaleString()}
                </Text>
              </View>
              <Text style={[styles.status, { color: colors.warning, fontFamily }]}>{item.report_status}</Text>
            </View>
            {item.report_details ? <Text style={[styles.body, { color: text, fontFamily, marginTop: 12 }]}>{item.report_details}</Text> : null}
            <View style={[styles.postBox, { backgroundColor: colors.surfaceAlt, borderColor: border }]}>
              <Text style={[styles.small, { color: muted, fontFamily }]}>{item.post_tag || 'Post'} · {new Date(item.post_created_at).toLocaleDateString()}</Text>
              <Text style={[styles.body, { color: text, fontFamily, marginTop: 7 }]}>{item.post_text || '[No text content]'}</Text>
            </View>
            <View style={styles.actions}>
              <Pressable accessibilityRole="button" onPress={() => openDecision(item, 'dismissed')} style={[styles.actionButton, { borderColor: border }]}>
                <XCircle size={16} color={muted} />
                <Text style={[styles.actionText, { color: text, fontFamily }]}>Dismiss report</Text>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={() => openDecision(item, 'resolved')} style={[styles.actionButton, { backgroundColor: colors.primaryAction, borderColor: colors.primaryAction }]}>
                <CheckCircle2 size={16} color="#FFFFFF" />
                <Text style={[styles.actionText, { color: '#FFFFFF', fontFamily }]}>Resolve report</Text>
              </Pressable>
            </View>
          </View>
        ))}

        {nextCursor ? (
          <Pressable accessibilityRole="button" disabled={loading} onPress={() => void loadQueue(true, nextCursor)} style={[styles.loadMore, { borderColor: border }]}>
            {loading ? <ActivityIndicator color={colors.primary} /> : <Text style={[styles.outlineButtonText, { color: colors.primary, fontFamily }]}>Load older reports</Text>}
          </Pressable>
        ) : null}
      </ScrollView>

      <Modal visible={!!selected} transparent animationType="slide" onRequestClose={() => { if (!saving) setSelected(null); }}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: surface, paddingBottom: Math.max(insets.bottom, 20) }]}>
            <Text style={[styles.sectionTitle, { color: text, fontFamily }]}>{decision === 'resolved' ? 'Resolve report' : 'Dismiss report'}</Text>
            <Text style={[styles.small, { color: muted, fontFamily, marginTop: 6 }]}>
              Add a brief explanation. This will be stored in the moderation audit record.
            </Text>
            <TextInput
              accessibilityLabel="Moderation decision explanation"
              value={rationale}
              onChangeText={setRationale}
              multiline
              maxLength={500}
              placeholder="Explain what you reviewed and why…"
              placeholderTextColor={muted}
              textAlignVertical="top"
              style={[styles.input, { color: text, backgroundColor: colors.surfaceAlt, borderColor: border, fontFamily }]}
            />
            <Text style={[styles.small, { color: muted, fontFamily, textAlign: 'right' }]}>{rationale.trim().length}/500</Text>
            {decisionError ? <Text accessibilityRole="alert" style={[styles.errorText, { color: colors.danger, fontFamily, marginTop: 8 }]}>{decisionError}</Text> : null}
            <View style={styles.actions}>
              <Pressable accessibilityRole="button" disabled={saving} onPress={() => setSelected(null)} style={[styles.actionButton, { borderColor: border }]}>
                <Text style={[styles.actionText, { color: text, fontFamily }]}>Cancel</Text>
              </Pressable>
              <Pressable accessibilityRole="button" disabled={saving} onPress={() => void submitDecision()} style={[styles.actionButton, { backgroundColor: colors.primaryAction, borderColor: colors.primaryAction, opacity: saving ? 0.65 : 1 }]}>
                {saving ? <ActivityIndicator color="#FFFFFF" /> : <Text style={[styles.actionText, { color: '#FFFFFF', fontFamily }]}>Confirm decision</Text>}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  header: { minHeight: 66, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: 1 },
  backButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  heading: { fontSize: 20, fontWeight: '800' },
  primaryButton: { minHeight: 46, paddingHorizontal: 20, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  buttonText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  cardTitle: { fontSize: 15, fontWeight: '800' },
  sectionTitle: { fontSize: 17, fontWeight: '800' },
  small: { fontSize: 11, lineHeight: 17 },
  muted: { fontSize: 13, lineHeight: 20 },
  notice: { flexDirection: 'row', gap: 10, padding: 12, borderRadius: 12, borderWidth: 1 },
  noticeText: { flex: 1, fontSize: 12, lineHeight: 18 },
  queueHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 22, marginBottom: 12 },
  outlineButton: { minHeight: 38, paddingHorizontal: 13, borderRadius: 9, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  outlineButtonText: { fontSize: 12, fontWeight: '800' },
  errorBox: { padding: 13, borderWidth: 1, borderRadius: 10, marginBottom: 12 },
  errorText: { fontSize: 12, lineHeight: 18 },
  empty: { alignItems: 'center', padding: 25, borderWidth: 1, borderRadius: 13, marginTop: 8 },
  card: { padding: 14, borderWidth: 1, borderRadius: 13, marginBottom: 12 },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  reportLabel: { fontSize: 10, fontWeight: '900', letterSpacing: 0.6 },
  status: { fontSize: 10, fontWeight: '800', textTransform: 'capitalize' },
  body: { fontSize: 13, lineHeight: 20 },
  postBox: { padding: 12, borderRadius: 9, borderWidth: 1, marginTop: 12 },
  actions: { flexDirection: 'row', gap: 8, marginTop: 14 },
  actionButton: { flex: 1, minHeight: 44, borderRadius: 9, borderWidth: 1, paddingHorizontal: 9, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  actionText: { fontSize: 11, fontWeight: '800' },
  loadMore: { minHeight: 46, borderWidth: 1, borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginTop: 6 },
  modalOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: '#0009' },
  modalCard: { borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20 },
  input: { minHeight: 112, borderWidth: 1, borderRadius: 10, padding: 12, marginTop: 16, fontSize: 13, lineHeight: 19 },
});
