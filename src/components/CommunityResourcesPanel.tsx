import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Pressable, ScrollView, View } from 'react-native';
import { ThemedText as Text, ThemedTextInput as TextInput } from './ThemedText';
import { X, ExternalLink, BookOpen, Plus, Check, XCircle, Trash2 } from 'lucide-react-native';
import {
  loadCommunityResources,
  submitCommunityResource,
  reviewCommunityResource,
  type CommunityResource,
} from '../../lib/community-resources';

type Props = {
  communityId: string;
  canParticipate: boolean;
  canManage: boolean;
  colors: { background: string; surface: string; text: string; muted: string; border: string; primaryAction: string };
  onClose: () => void;
};

export function CommunityResourcesPanel({ communityId, canParticipate, canManage, colors, onClose }: Props) {
  const [resources, setResources] = useState<CommunityResource[]>([]);
  const [loading, setLoading] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busyIds, setBusyIds] = useState<Record<string, boolean>>({});
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [url, setUrl] = useState('');
  const [category, setCategory] = useState('General');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const refresh = useCallback(async () => {
    setLoading(true);
    setError('');
    try { setResources(await loadCommunityResources(communityId)); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Community resources could not be loaded.'); }
    finally { setLoading(false); }
  }, [communityId]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => { void refresh(); });
    return () => cancelAnimationFrame(frame);
  }, [refresh]);

  const submit = async () => {
    if (saving) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await submitCommunityResource(communityId,{ title,description,url,category });
      setTitle('');
      setDescription('');
      setUrl('');
      setCategory('General');
      setFormOpen(false);
      setNotice('Resource submitted for moderator review.');
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Resource could not be submitted.');
    } finally {
      setSaving(false);
    }
  };

  const review = async (resource: CommunityResource, decision: 'approved' | 'rejected' | 'removed') => {
    if (busyIds[resource.id]) return;
    const label = decision === 'approved' ? 'approve' : decision === 'rejected' ? 'reject' : 'remove';
    Alert.alert('Confirm resource action', `Are you sure you want to ${label} this resource?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: label[0].toUpperCase()+label.slice(1), style: decision === 'approved' ? 'default' : 'destructive',
        onPress: () => { void (async () => {
          setBusyIds(current => ({ ...current, [resource.id]: true }));
          setError('');
          setNotice('');
          try {
            await reviewCommunityResource(resource.id,decision);
            setNotice(decision === 'approved' ? 'Resource published.' : decision === 'rejected' ? 'Resource rejected.' : 'Resource removed.');
            await refresh();
          } catch (cause) {
            setError(cause instanceof Error ? cause.message : 'Resource review failed.');
          } finally {
            setBusyIds(current => ({ ...current, [resource.id]: false }));
          }
        })(); },
      },
    ]);
  };

  const openResource = async (resource: CommunityResource) => {
    if (!/^https?:\/\//i.test(resource.url)) return;
    try { await Linking.openURL(resource.url); }
    catch { setError('This resource link could not be opened.'); }
  };

  const field = { color: colors.text, backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 9, padding: 11, marginTop: 9 } as const;

  return (
    <View style={{ flex: 1, gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <View>
          <Text style={{ color: colors.text, fontSize: 16, fontWeight: '800' }}>Community resources</Text>
          <Text style={{ color: colors.muted, fontSize: 11, marginTop: 3 }}>Useful links reviewed by moderators</Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}>
          {canParticipate ? (
            <Pressable onPress={() => setFormOpen(value => !value)} style={{ flexDirection: 'row', alignItems: 'center', gap: 5, padding: 8, borderRadius: 8, backgroundColor: colors.primaryAction }}>
              <Plus size={14} color="#FFFFFF" />
              <Text style={{ color: '#FFFFFF', fontSize: 10, fontWeight: '800' }}>Suggest</Text>
            </Pressable>
          ) : null}
          <Pressable accessibilityRole="button" accessibilityLabel="Close community resources" onPress={onClose} hitSlop={6} style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}><X size={19} color={colors.text} /></Pressable>
        </View>
      </View>

      {formOpen && canParticipate ? (
        <View style={{ padding: 13, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface }}>
          <Text style={{ color: colors.text, fontSize: 13, fontWeight: '800' }}>Suggest a resource</Text>
          <TextInput value={title} onChangeText={setTitle} maxLength={100} placeholder="Resource title" placeholderTextColor={colors.muted} style={field} />
          <TextInput value={description} onChangeText={setDescription} maxLength={1000} multiline placeholder="What is it useful for?" placeholderTextColor={colors.muted} style={[field,{ minHeight: 65, textAlignVertical: 'top' }]} />
          <TextInput value={url} onChangeText={setUrl} maxLength={1000} autoCapitalize="none" placeholder="https://…" placeholderTextColor={colors.muted} style={field} />
          <TextInput value={category} onChangeText={setCategory} maxLength={40} placeholder="Category" placeholderTextColor={colors.muted} style={field} />
          <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 14, marginTop: 12 }}>
            <Pressable onPress={() => setFormOpen(false)} disabled={saving}><Text style={{ color: colors.muted, fontSize: 11, fontWeight: '700' }}>Cancel</Text></Pressable>
            <Pressable onPress={() => void submit()} disabled={saving || title.trim().length < 3 || !url.trim()}>
              {saving ? <ActivityIndicator size="small" color={colors.primaryAction} /> : <Text style={{ color: colors.primaryAction, fontSize: 11, fontWeight: '800' }}>Submit for review</Text>}
            </Pressable>
          </View>
        </View>
      ) : null}

      {error ? <Text accessibilityRole="alert" style={{ color: '#D94848', fontSize: 12 }}>{error}</Text> : null}
      {notice ? <Text accessibilityRole="status" style={{ color: colors.primaryAction, fontSize: 12 }}>{notice}</Text> : null}
      {loading ? <ActivityIndicator color={colors.primaryAction} style={{ marginTop: 18 }} /> : null}

      <ScrollView contentContainerStyle={{ paddingBottom: 28 }}>
        {resources.map(resource => (
          <View key={resource.id} style={{ padding: 12, borderRadius: 11, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, marginTop: 9 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.text, fontSize: 13, fontWeight: '800' }}>{resource.title}</Text>
                <Text style={{ color: colors.muted, fontSize: 10, marginTop: 3 }}>{resource.category} · {resource.status}</Text>
              </View>
              {resource.status === 'approved' ? (
                <Pressable onPress={() => void openResource(resource)} accessibilityRole="link" accessibilityLabel="Open resource">
                  <ExternalLink size={17} color={colors.primaryAction} />
                </Pressable>
              ) : null}
            </View>
            {resource.description ? <Text style={{ color: colors.muted, fontSize: 11, lineHeight: 17, marginTop: 8 }}>{resource.description}</Text> : null}
            {resource.status === 'approved' ? (
              <Pressable onPress={() => void openResource(resource)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 9 }}>
                <BookOpen size={13} color={colors.primaryAction} />
                <Text numberOfLines={1} style={{ color: colors.primaryAction, fontSize: 10, flex: 1 }}>{resource.url}</Text>
              </Pressable>
            ) : null}
            {canManage && resource.status === 'pending' ? (
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                <Pressable onPress={() => void review(resource,'approved')} disabled={!!busyIds[resource.id]} style={{ flexDirection: 'row', alignItems: 'center', gap: 5, padding: 7, borderRadius: 7, backgroundColor: colors.primaryAction }}>
                  {busyIds[resource.id] ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Check size={13} color="#FFFFFF" />}
                  <Text style={{ color: '#FFFFFF', fontSize: 10, fontWeight: '800' }}>Approve</Text>
                </Pressable>
                <Pressable onPress={() => void review(resource,'rejected')} disabled={!!busyIds[resource.id]} style={{ flexDirection: 'row', alignItems: 'center', gap: 5, padding: 7, borderRadius: 7, borderWidth: 1, borderColor: '#D94848' }}>
                  <XCircle size={13} color="#D94848" />
                  <Text style={{ color: '#D94848', fontSize: 10, fontWeight: '800' }}>Reject</Text>
                </Pressable>
              </View>
            ) : null}
            {canManage && resource.status === 'approved' ? (
              <Pressable onPress={() => void review(resource,'removed')} disabled={!!busyIds[resource.id]} style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 9 }}>
                <Trash2 size={13} color="#D94848" />
                <Text style={{ color: '#D94848', fontSize: 10, fontWeight: '700' }}>Remove from library</Text>
              </Pressable>
            ) : null}
          </View>
        ))}
        {!loading && resources.length === 0 ? (
          <View style={{ alignItems: 'center', paddingVertical: 34 }}>
            <BookOpen size={27} color={colors.muted} />
            <Text style={{ color: colors.text, fontSize: 13, fontWeight: '700', marginTop: 10 }}>No resources yet</Text>
            <Text style={{ color: colors.muted, fontSize: 11, marginTop: 5 }}>Suggested links will appear after moderator review.</Text>
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}
