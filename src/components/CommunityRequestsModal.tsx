import React, { useEffect, useState, useCallback } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, View } from 'react-native';
import { ThemedText as Text } from './ThemedText';
import { Check, X } from 'lucide-react-native';
import { Avatar } from './Avatar';
import { loadCommunityRequests, reviewCommunityRequest, type CommunityJoinRequest } from '../../lib/communities';

type Props = {
  visible: boolean; communityId: string | null; communityName: string;
  colors: { background: string; surface: string; text: string; muted: string; border: string; primaryAction: string };
  onClose: () => void; onUpdated: () => void;
};
export function CommunityRequestsModal({ visible, communityId, communityName, colors, onClose, onUpdated }: Props) {
  const [requests, setRequests] = useState<CommunityJoinRequest[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyIds, setBusyIds] = useState<Record<string, boolean>>({});
  const [error, setError] = useState('');
  const refresh = useCallback(async () => {
    if (!communityId) return;
    setLoading(true); setError('');
    try { setRequests(await loadCommunityRequests(communityId)); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Requests could not be loaded.'); }
    finally { setLoading(false); }
  }, [communityId]);
  useEffect(() => {
    if (!visible) return;
    const timer = setTimeout(() => { void refresh(); }, 0);
    return () => clearTimeout(timer);
  }, [visible, refresh]);
  const decide = async (userId: string, decision: 'active' | 'declined') => {
    if (!communityId) return;
    setBusyIds(current => ({ ...current, [userId]: true }));
    try {
      await reviewCommunityRequest(communityId, userId, decision);
      setRequests(current => current.filter(item => item.userId !== userId));
      onUpdated();
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Request could not be updated.'); }
    finally { setBusyIds(current => ({ ...current, [userId]: false })); }
  };
  return <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
    <View style={{ flex: 1, backgroundColor: colors.background, paddingTop: 24 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, paddingBottom: 14, borderBottomWidth: 1, borderColor: colors.border }}>
        <View><Text style={{ color: colors.text, fontSize: 19, fontWeight: '800' }}>Join requests</Text><Text style={{ color: colors.muted, fontSize: 11, marginTop: 3 }}>{communityName}</Text></View>
        <Pressable accessibilityRole="button" accessibilityLabel="Close join requests" onPress={onClose} hitSlop={8} style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}><X size={22} color={colors.text} /></Pressable>
      </View>
      {loading ? <ActivityIndicator color={colors.primaryAction} style={{ marginTop: 28 }} /> : null}
      {error ? <Text style={{ color: '#D94848', margin: 18 }}>{error}</Text> : null}
      <ScrollView contentContainerStyle={{ padding: 18 }}>
        {requests.map(request => <View key={request.userId} style={{ flexDirection: 'row', alignItems: 'center', gap: 11, paddingVertical: 12, borderBottomWidth: 1, borderColor: colors.border }}>
          <Avatar name={request.displayName} imageUrl={request.avatarUrl} size={43} />
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.text, fontWeight: '800' }}>{request.displayName}</Text>
            <Text style={{ color: colors.muted, fontSize: 11, marginTop: 3 }}>@{request.username}</Text>
          </View>
          <Pressable accessibilityLabel="Decline request" disabled={!!busyIds[request.userId]} onPress={() => void decide(request.userId,'declined')} style={{ width: 36, height: 36, borderRadius: 9, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' }}><X size={17} color="#D94848" /></Pressable>
          <Pressable accessibilityLabel="Approve request" disabled={!!busyIds[request.userId]} onPress={() => void decide(request.userId,'active')} style={{ width: 36, height: 36, borderRadius: 9, backgroundColor: colors.primaryAction, alignItems: 'center', justifyContent: 'center' }}>{busyIds[request.userId] ? <ActivityIndicator color="#FFFFFF" size="small" /> : <Check size={17} color="#FFFFFF" />}</Pressable>
        </View>)}
        {!loading && requests.length===0 ? <Text style={{ color: colors.muted, textAlign: 'center', marginTop: 36 }}>No pending requests.</Text> : null}
      </ScrollView>
    </View>
  </Modal>;
}
