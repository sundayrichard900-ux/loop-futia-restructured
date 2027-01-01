import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import { ThemedText as Text } from './ThemedText';
import { X, Users, FileText, MessageCircle, Heart, CalendarDays } from 'lucide-react-native';
import { loadCommunityInsights, type CommunityInsights } from '../../lib/community-insights';

type Props = {
  communityId: string;
  communityName: string;
  colors: { background: string; surface: string; text: string; muted: string; border: string; primaryAction: string };
  onClose: () => void;
};

export function CommunityInsightsPanel({ communityId, communityName, colors, onClose }: Props) {
  const [period, setPeriod] = useState<7 | 30 | 90>(30);
  const [insights, setInsights] = useState<CommunityInsights | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    setLoading(true);
    setError('');
    try { setInsights(await loadCommunityInsights(communityId, period)); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Community insights could not be loaded.'); }
    finally { setLoading(false); }
  }, [communityId, period]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => { void refresh(); });
    return () => cancelAnimationFrame(frame);
  }, [refresh]);

  const metrics = insights ? [
    { label: 'Active members', value: insights.member_count, detail: '+' + insights.new_members + ' new', icon: Users },
    { label: 'Posts', value: insights.posts, detail: 'In selected period', icon: FileText },
    { label: 'Comments', value: insights.comments, detail: 'In selected period', icon: MessageCircle },
    { label: 'Likes', value: insights.likes, detail: 'In selected period', icon: Heart },
    { label: 'Upcoming events', value: insights.upcoming_events, detail: insights.going_rsvps + ' going RSVPs', icon: CalendarDays },
  ] : [];

  const maxActivity = Math.max(1, ...(insights?.daily_activity ?? []).map(day => day.posts + day.comments));

  return (
    <View style={{ flex: 1, gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <View>
          <Text style={{ color: colors.text, fontSize: 16, fontWeight: '800' }}>Community insights</Text>
          <Text style={{ color: colors.muted, fontSize: 11, marginTop: 3 }}>{communityName} · aggregate activity only</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Close community insights" onPress={onClose} hitSlop={6} style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}><X size={19} color={colors.text} /></Pressable>
      </View>
      <View style={{ flexDirection: 'row', gap: 7 }}>
        {([7,30,90] as const).map(days => (
          <Pressable key={days} onPress={() => setPeriod(days)}
            style={{ paddingVertical: 7, paddingHorizontal: 13, borderRadius: 8, borderWidth: 1, borderColor: period === days ? colors.primaryAction : colors.border, backgroundColor: period === days ? colors.surface : 'transparent' }}>
            <Text style={{ color: period === days ? colors.primaryAction : colors.muted, fontSize: 11, fontWeight: '800' }}>{days} days</Text>
          </Pressable>
        ))}
      </View>
      {loading ? <ActivityIndicator color={colors.primaryAction} style={{ marginTop: 20 }} /> : null}
      {error ? <Text accessibilityRole="alert" style={{ color: '#D94848', fontSize: 12 }}>{error}</Text> : null}
      {insights ? (
        <ScrollView contentContainerStyle={{ paddingBottom: 28 }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 9 }}>
            {metrics.map(metric => {
              const Icon = metric.icon;
              return (
                <View key={metric.label} style={{ width: '48%', minHeight: 100, padding: 12, borderRadius: 11, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                    <Text style={{ color: colors.muted, fontSize: 10, fontWeight: '700' }}>{metric.label}</Text>
                    <Icon size={15} color={colors.primaryAction} />
                  </View>
                  <Text style={{ color: colors.text, fontSize: 24, fontWeight: '800', marginTop: 9 }}>{metric.value}</Text>
                  <Text style={{ color: colors.muted, fontSize: 10, marginTop: 3 }}>{metric.detail}</Text>
                </View>
              );
            })}
          </View>
          <Text style={{ color: colors.text, fontSize: 14, fontWeight: '800', marginTop: 22 }}>Daily activity</Text>
          <Text style={{ color: colors.muted, fontSize: 10, marginTop: 3 }}>Posts and comments · most recent {period} days</Text>
          <View style={{ marginTop: 10, padding: 12, borderRadius: 11, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, gap: 10 }}>
            {(insights.daily_activity ?? []).slice(-14).map(day => {
              const total = day.posts + day.comments;
              const width = Math.max(total > 0 ? 3 : 0, Math.round(total / maxActivity * 100));
              return (
                <View key={day.date} style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}>
                  <Text style={{ width: 48, color: colors.muted, fontSize: 9 }}>{new Date(day.date).toLocaleDateString(undefined,{day:'numeric',month:'short'})}</Text>
                  <View style={{ flex: 1, height: 7, borderRadius: 5, backgroundColor: colors.background, overflow: 'hidden' }}>
                    <View style={{ width: width + '%', height: 7, borderRadius: 5, backgroundColor: colors.primaryAction }} />
                  </View>
                  <Text style={{ width: 24, color: colors.text, fontSize: 10, textAlign: 'right' }}>{total}</Text>
                </View>
              );
            })}
          </View>
        </ScrollView>
      ) : null}
    </View>
  );
}
