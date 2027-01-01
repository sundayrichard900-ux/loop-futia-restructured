import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Modal, Pressable, ScrollView, View } from 'react-native';
import { ThemedText as Text } from './ThemedText';
import { X, ShieldCheck, UserMinus, Ban, ChevronDown, History, ArrowLeft } from 'lucide-react-native';
import { Avatar } from './Avatar';
import { loadCommunityMembers, loadCommunityModerationEvents, manageCommunityMember, transferCommunityOwnership, type CommunityMember, type CommunityModerationEvent } from '../../lib/communities';

type Props = {
  visible: boolean;
  communityId: string | null;
  communityName: string;
  currentUserId: string;
  currentRole: 'owner' | 'moderator' | 'member' | null;
  colors: { background: string; surface: string; text: string; muted: string; border: string; primaryAction: string };
  onClose: () => void;
  onUpdated: () => void;
};

export function CommunityMembersModal({ visible, communityId, communityName, currentUserId, currentRole, colors, onClose, onUpdated }: Props) {
  const [members, setMembers] = useState<CommunityMember[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyIds, setBusyIds] = useState<Record<string, boolean>>({});
  const [error, setError] = useState('');
  const [showHistory, setShowHistory] = useState(false);
  const [events, setEvents] = useState<CommunityModerationEvent[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const canModerate = currentRole === 'owner' || currentRole === 'moderator';

  const refresh = useCallback(async () => {
    if (!communityId) return;
    setLoading(true);
    setError('');
    try { setMembers(await loadCommunityMembers(communityId)); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Members could not be loaded.'); }
    finally { setLoading(false); }
  }, [communityId]);

  useEffect(() => {
    if (!visible) return;
    const frame = requestAnimationFrame(() => { void refresh(); });
    return () => cancelAnimationFrame(frame);
  }, [visible, refresh]);

  const openHistory = async () => {
    if (!communityId || !canModerate) return;
    setShowHistory(true);
    setHistoryLoading(true);
    setError('');
    try { setEvents(await loadCommunityModerationEvents(communityId)); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Moderation history could not be loaded.'); }
    finally { setHistoryLoading(false); }
  };

  const transferOwnership = (member: CommunityMember) => {
    if (!communityId || currentRole !== 'owner' || member.role === 'owner') return;
    Alert.alert(
      'Transfer community ownership',
      `Make ${member.displayName} the new owner? You will become a moderator and lose owner-only controls.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Transfer ownership', style: 'destructive', onPress: () => {
          void (async () => {
            setBusyIds(current => ({ ...current, [member.userId]: true }));
            setError('');
            try {
              await transferCommunityOwnership(communityId, member.userId);
              await refresh();
              onUpdated();
              onClose();
            } catch (cause) {
              setError(cause instanceof Error ? cause.message : 'Ownership could not be transferred.');
            } finally {
              setBusyIds(current => ({ ...current, [member.userId]: false }));
            }
          })();
        } },
      ]
    );
  };

  const perform = async (member: CommunityMember, action: 'remove' | 'ban' | 'promote_moderator' | 'demote_moderator') => {
    if (!communityId || busyIds[member.userId]) return;
    const actionLabel = action === 'remove' ? 'remove this member' :
      action === 'ban' ? 'ban this member' :
      action === 'promote_moderator' ? 'make this member a moderator' : 'remove this member’s moderator role';
    Alert.alert('Confirm community action', `Are you sure you want to ${actionLabel}?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Continue', style: action === 'ban' || action === 'remove' ? 'destructive' : 'default',
        onPress: () => { void (async () => {
          setBusyIds(current => ({ ...current, [member.userId]: true }));
          setError('');
          try {
            await manageCommunityMember(communityId, member.userId, action);
            await refresh();
            onUpdated();
          } catch (cause) {
            setError(cause instanceof Error ? cause.message : 'Member action could not be completed.');
          } finally {
            setBusyIds(current => ({ ...current, [member.userId]: false }));
          }
        })(); },
      },
    ]);
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: colors.background, paddingTop: 24 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, paddingBottom: 14, borderBottomWidth: 1, borderColor: colors.border }}>
          <View>
            <Text style={{ color: colors.text, fontSize: 19, fontWeight: '800' }}>Members</Text>
            <Text style={{ color: colors.muted, fontSize: 11, marginTop: 3 }}>{communityName} · {members.length}</Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            {canModerate && !showHistory ? (
              <Pressable onPress={() => void openHistory()} accessibilityRole="button" accessibilityLabel="View moderation history"
                style={{ flexDirection: 'row', alignItems: 'center', gap: 5, padding: 8, borderRadius: 8, borderWidth: 1, borderColor: colors.border }}>
                <History size={15} color={colors.primaryAction} />
                <Text style={{ color: colors.text, fontSize: 11, fontWeight: '700' }}>History</Text>
              </Pressable>
            ) : null}
            {showHistory ? <Pressable onPress={() => setShowHistory(false)} hitSlop={10}><ArrowLeft size={20} color={colors.text} /></Pressable> : null}
            <Pressable onPress={onClose} hitSlop={12}><X size={22} color={colors.text} /></Pressable>
          </View>
        </View>
        {showHistory ? (
          <>
            {historyLoading ? <ActivityIndicator color={colors.primaryAction} style={{ marginTop: 28 }} /> : null}
            <ScrollView contentContainerStyle={{ padding: 16 }}>
              {events.map(event => {
                const labels = { remove: 'Removed member', ban: 'Banned member', promote_moderator: 'Promoted moderator', demote_moderator: 'Removed moderator role' };
                return (
                  <View key={event.id} style={{ paddingVertical: 12, borderBottomWidth: 1, borderColor: colors.border }}>
                    <Text style={{ color: colors.text, fontWeight: '700', fontSize: 13 }}>{labels[event.action]}</Text>
                    <Text style={{ color: colors.muted, fontSize: 12, marginTop: 4 }}>{event.actorName} · {event.targetName}</Text>
                    <Text style={{ color: colors.muted, fontSize: 10, marginTop: 3 }}>{new Date(event.createdAt).toLocaleString()}</Text>
                  </View>
                );
              })}
              {!historyLoading && events.length === 0 ? <Text style={{ color: colors.muted, textAlign: 'center', marginTop: 36 }}>No moderation actions recorded.</Text> : null}
            </ScrollView>
          </>
        ) : (
          <>
        {loading ? <ActivityIndicator color={colors.primaryAction} style={{ marginTop: 28 }} /> : null}
        {error ? <Text accessibilityRole="alert" style={{ color: '#D94848', margin: 16 }}>{error}</Text> : null}
        <ScrollView contentContainerStyle={{ padding: 16 }}>
          {members.map(member => {
            const isSelf = member.userId === currentUserId;
            const canAct = canModerate && !isSelf && member.role !== 'owner' &&
              (currentRole === 'owner' || member.role === 'member');
            return (
              <View key={member.userId} style={{ paddingVertical: 12, borderBottomWidth: 1, borderColor: colors.border }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 11 }}>
                  <Avatar name={member.displayName} imageUrl={member.avatarUrl} size={43} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: colors.text, fontWeight: '800' }}>{member.displayName}{isSelf ? ' · You' : ''}</Text>
                    <Text style={{ color: colors.muted, fontSize: 11, marginTop: 3 }}>@{member.username || 'member'}</Text>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    {member.role !== 'member' ? <ShieldCheck size={14} color={colors.primaryAction} /> : null}
                    <Text style={{ color: colors.muted, fontSize: 11, textTransform: 'capitalize' }}>{member.role}</Text>
                  </View>
                </View>
                {canAct ? (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10, marginLeft: 54 }}>
                    {currentRole === 'owner' && member.role === 'member' ? (
                      <Pressable onPress={() => void perform(member,'promote_moderator')} disabled={!!busyIds[member.userId]}
                        style={{ paddingHorizontal: 10, paddingVertical: 7, borderRadius: 8, borderWidth: 1, borderColor: colors.border, flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                        <ShieldCheck size={13} color={colors.primaryAction} />
                        <Text style={{ color: colors.text, fontSize: 10, fontWeight: '700' }}>Make moderator</Text>
                      </Pressable>
                    ) : null}
                    {currentRole === 'owner' && member.role !== 'owner' ? (
                      <Pressable onPress={() => transferOwnership(member)} disabled={!!busyIds[member.userId]}
                        style={{ paddingHorizontal: 10, paddingVertical: 7, borderRadius: 8, borderWidth: 1, borderColor: colors.border }}>
                        <Text style={{ color: colors.primaryAction, fontSize: 10, fontWeight: '700' }}>Transfer ownership</Text>
                      </Pressable>
                    ) : null}
                    {currentRole === 'owner' && member.role === 'moderator' ? (
                      <Pressable onPress={() => void perform(member,'demote_moderator')} disabled={!!busyIds[member.userId]}
                        style={{ paddingHorizontal: 10, paddingVertical: 7, borderRadius: 8, borderWidth: 1, borderColor: colors.border, flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                        <ChevronDown size={13} color={colors.muted} />
                        <Text style={{ color: colors.text, fontSize: 10, fontWeight: '700' }}>Remove moderator</Text>
                      </Pressable>
                    ) : null}
                    <Pressable onPress={() => void perform(member,'remove')} disabled={!!busyIds[member.userId]}
                      style={{ paddingHorizontal: 10, paddingVertical: 7, borderRadius: 8, borderWidth: 1, borderColor: colors.border, flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                      {busyIds[member.userId] ? <ActivityIndicator size="small" color={colors.primaryAction} /> : <UserMinus size={13} color={colors.muted} />}
                      <Text style={{ color: colors.text, fontSize: 10, fontWeight: '700' }}>Remove</Text>
                    </Pressable>
                    <Pressable onPress={() => void perform(member,'ban')} disabled={!!busyIds[member.userId]}
                      style={{ paddingHorizontal: 10, paddingVertical: 7, borderRadius: 8, borderWidth: 1, borderColor: colors.border, flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                      <Ban size={13} color="#D94848" />
                      <Text style={{ color: '#D94848', fontSize: 10, fontWeight: '700' }}>Ban</Text>
                    </Pressable>
                  </View>
                ) : null}
              </View>
            );
          })}
          {!loading && members.length === 0 ? <Text style={{ color: colors.muted, textAlign: 'center', marginTop: 36 }}>No active members found.</Text> : null}
        </ScrollView>
          </>
        )}
      </View>
    </Modal>
  );
}
