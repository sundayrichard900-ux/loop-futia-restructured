import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { X, Trash2, Plus } from 'lucide-react-native';
import { loadFeedTopics, removeFeedTopic, saveFeedTopic, type FeedTopic, type FeedTopicDirection } from '../../lib/feed-topics';

type Colors = {
  bg: string; surface: string; surfaceAlt: string; text: string; muted: string;
  border: string; primary: string; primaryAction: string; primaryTint: string;
};
type Props = {
  visible: boolean;
  userId: string;
  colors: Colors;
  onClose: () => void;
  onSaved: () => void;
};

export function FeedTuningModal({ visible, userId, colors, onClose, onSaved }: Props) {
  const [topics, setTopics] = useState<FeedTopic[]>([]);
  const [term, setTerm] = useState('');
  const [direction, setDirection] = useState<FeedTopicDirection>('more');
  const [duration, setDuration] = useState<1 | 3 | 7>(3);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');

  const refresh = async () => {
    if (!userId) return;
    setLoading(true);
    setError('');
    try { setTopics(await loadFeedTopics(userId)); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Feed preferences could not be loaded.'); }
    finally { setLoading(false); }
  };

  useEffect(() => {
    if (!visible || !userId) return;
    let cancelled = false;
    setLoading(true);
    setError('');
    loadFeedTopics(userId).then(items => { if (!cancelled) setTopics(items); })
      .catch(reason => { if (!cancelled) setError(reason instanceof Error ? reason.message : 'Feed preferences could not be loaded.'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [visible, userId]);

  const save = async () => {
    setSaving(true);
    setError('');
    try {
      await saveFeedTopic(userId, term, direction, duration);
      setTerm('');
      await refresh();
      onSaved();
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Your feed preference could not be saved.'); }
    finally { setSaving(false); }
  };

  const remove = async (topic: FeedTopic) => {
    setBusyId(topic.id);
    setError('');
    try {
      await removeFeedTopic(userId, topic.id);
      setTopics(current => current.filter(item => item.id !== topic.id));
      onSaved();
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'The preference could not be removed.'); }
    finally { setBusyId(''); }
  };

  const chip = (selected: boolean) => ({
    borderWidth: 1, borderColor: selected ? colors.primary : colors.border,
    backgroundColor: selected ? colors.primaryTint : colors.surfaceAlt,
    borderRadius: 20, paddingHorizontal: 13, minHeight: 38,
    alignItems: 'center' as const, justifyContent: 'center' as const,
  });

  return <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
    <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: '#0009' }}>
      <View style={{ maxHeight: '88%', backgroundColor: colors.surface, borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 20 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.text, fontSize: 19, fontWeight: '800' }}>Tune your feed</Text>
            <Text style={{ color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: 4 }}>Choose topics you want to see more or less of. Preferences expire automatically.</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Close feed preferences" onPress={onClose} hitSlop={8} style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
            <X size={21} color={colors.text} />
          </Pressable>
        </View>
        <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <Text style={{ color: colors.text, fontSize: 12, fontWeight: '700', marginTop: 14, marginBottom: 7 }}>Topic or phrase</Text>
          <TextInput value={term} onChangeText={value => setTerm(value.slice(0, 50))} maxLength={50} placeholder="e.g. football, design, #technology" placeholderTextColor={colors.muted} returnKeyType="done" style={{ minHeight: 48, borderWidth: 1, borderColor: colors.border, borderRadius: 10, paddingHorizontal: 13, color: colors.text, backgroundColor: colors.surfaceAlt }} />
          <Text style={{ color: colors.text, fontSize: 12, fontWeight: '700', marginTop: 15, marginBottom: 8 }}>Show me</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {(['more', 'less'] as const).map(value => <Pressable key={value} accessibilityRole="radio" accessibilityState={{ selected: direction === value }} onPress={() => setDirection(value)} style={[chip(direction === value), { flex: 1 }]}>
              <Text style={{ color: direction === value ? colors.primary : colors.text, fontWeight: '700', fontSize: 12 }}>{value === 'more' ? 'More like this' : 'Less like this'}</Text>
            </Pressable>)}
          </View>
          <Text style={{ color: colors.text, fontSize: 12, fontWeight: '700', marginTop: 15, marginBottom: 8 }}>Keep this preference for</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {([1, 3, 7] as const).map(value => <Pressable key={value} accessibilityRole="radio" accessibilityState={{ selected: duration === value }} onPress={() => setDuration(value)} style={[chip(duration === value), { flex: 1 }]}>
              <Text style={{ color: duration === value ? colors.primary : colors.text, fontWeight: '700', fontSize: 12 }}>{value} {value === 1 ? 'day' : 'days'}</Text>
            </Pressable>)}
          </View>
          <Pressable accessibilityRole="button" onPress={() => void save()} disabled={saving || term.trim().replace(/^#/, '').length < 2} style={{ minHeight: 46, marginTop: 15, borderRadius: 10, backgroundColor: colors.primaryAction, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 7, opacity: saving || term.trim().replace(/^#/, '').length < 2 ? 0.5 : 1 }}>
            {saving ? <ActivityIndicator color="#FFFFFF" /> : <Plus size={17} color="#FFFFFF" />}
            <Text style={{ color: '#FFFFFF', fontWeight: '800' }}>{saving ? 'Saving…' : 'Apply preference'}</Text>
          </Pressable>
          {!!error && <Text accessibilityRole="alert" style={{ color: '#D94848', fontSize: 12, marginTop: 10 }}>{error}</Text>}
          <View style={{ height: 1, backgroundColor: colors.border, marginVertical: 18 }} />
          <Text style={{ color: colors.text, fontSize: 13, fontWeight: '800', marginBottom: 8 }}>Active preferences</Text>
          {loading ? <ActivityIndicator color={colors.primary} style={{ paddingVertical: 18 }} /> : topics.length === 0 ? <Text style={{ color: colors.muted, fontSize: 12, paddingVertical: 12 }}>No temporary topic preferences yet.</Text> : topics.map(topic => <View key={topic.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderBottomWidth: 1, borderColor: colors.border }}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.text, fontSize: 13, fontWeight: '700' }}>{topic.term}</Text>
              <Text style={{ color: colors.muted, fontSize: 11, marginTop: 3 }}>{topic.direction === 'more' ? 'Show more' : 'Show less'} · Expires {new Date(topic.expiresAt).toLocaleDateString()}</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel={'Remove preference for ' + topic.term} disabled={busyId === topic.id} onPress={() => void remove(topic)} hitSlop={7} style={{ minWidth: 40, minHeight: 40, alignItems: 'center', justifyContent: 'center' }}>
              {busyId === topic.id ? <ActivityIndicator size="small" color={colors.muted} /> : <Trash2 size={17} color={colors.muted} />}
            </Pressable>
          </View>)}
          <View style={{ height: 18 }} />
        </ScrollView>
      </View>
    </View>
  </Modal>;
}
