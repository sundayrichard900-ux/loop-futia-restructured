import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { Avatar } from './Avatar';
import {
  loadCommunityMemberDirectory,
  setCommunityMemberRole,
  type CommunityMemberEntry,
} from '../../lib/community-members';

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
  currentUserId: string;
  role: 'owner' | 'moderator';
  colors: PanelColors;
  onClose: () => void;
};

export function CommunityMembersPanel({ communityId, currentUserId, role, colors, onClose }: Props) {
  const [members, setMembers] = useState<CommunityMemberEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyIds, setBusyIds] = useState<Record<string, boolean>>({});
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const canManageRoles = role === 'owner';

  const refresh = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setMembers(await loadCommunityMemberDirectory(communityId));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Community members could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, [communityId]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => { void refresh(); });
    return () => cancelAnimationFrame(frame);
  }, [refresh]);

  const changeRole = async (member: CommunityMemberEntry) => {
    if (!canManageRoles || member.member_role === 'owner' || member.user_id === currentUserId) return;
    const nextRole = member.member_role === 'moderator' ? 'member' : 'moderator';
    setBusyIds(current => ({ ...current, [member.user_id]: true }));
    setError('');
    setNotice('');
    try {
      await setCommunityMemberRole(communityId, member.user_id, nextRole);
      setNotice(nextRole === 'moderator' ? 'Moderator role assigned.' : 'Moderator role removed.');
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Member role could not be updated.');
    } finally {
      setBusyIds(current => ({ ...current, [member.user_id]: false }));
    }
  };

  return (
    <View style={{ flex: 1, gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <View>
          <Text style={{ color: colors.text, fontSize: 16, fontWeight: '800' }}>Community members</Text>
          <Text style={{ color: colors.muted, fontSize: 11, marginTop: 3 }}>
            {canManageRoles ? 'Manage moderator appointments' : 'Member directory · read only'}
          </Text>
        </View>
        <Pressable onPress={onClose} style={{ paddingVertical: 7, paddingHorizontal: 10 }}>
          <Text style={{ color: colors.primaryAction, fontSize: 12, fontWeight: '800' }}>Back</Text>
        </Pressable>
      </View>
      {error ? <Text accessibilityRole="alert" style={{ color: '#D94848', fontSize: 12 }}>{error}</Text> : null}
      {notice ? <Text accessibilityRole="status" style={{ color: colors.primaryAction, fontSize: 12 }}>{notice}</Text> : null}
      {loading ? <ActivityIndicator color={colors.primaryAction} style={{ marginTop: 18 }} /> : null}
      <ScrollView contentContainerStyle={{ paddingBottom: 20 }}>
        {members.map(member => (
          <View key={member.user_id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 11, borderBottomWidth: 1, borderColor: colors.border }}>
            <Avatar name={member.display_name ?? member.username ?? 'LOOP member'} imageUrl={member.avatar_url} size={40} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.text, fontSize: 12, fontWeight: '800' }}>{member.display_name ?? 'LOOP member'}</Text>
              <Text style={{ color: colors.muted, fontSize: 10, marginTop: 3 }}>
                {member.username ? `@${member.username} · ` : ''}{member.member_role}
              </Text>
            </View>
            {canManageRoles && member.member_role !== 'owner' && member.user_id !== currentUserId ? (
              <Pressable onPress={() => void changeRole(member)} disabled={!!busyIds[member.user_id]}
                style={{ minWidth: 104, paddingHorizontal: 9, paddingVertical: 8, borderRadius: 8, borderWidth: 1, borderColor: colors.border, alignItems: 'center', opacity: busyIds[member.user_id] ? 0.55 : 1 }}>
                {busyIds[member.user_id] ? <ActivityIndicator size="small" color={colors.primaryAction} /> : (
                  <Text style={{ color: colors.primaryAction, fontSize: 10, fontWeight: '800' }}>
                    {member.member_role === 'moderator' ? 'Remove moderator' : 'Make moderator'}
                  </Text>
                )}
              </Pressable>
            ) : null}
          </View>
        ))}
        {!loading && members.length === 0 ? (
          <Text style={{ color: colors.muted, textAlign: 'center', marginTop: 30, fontSize: 12 }}>No active members found.</Text>
        ) : null}
      </ScrollView>
    </View>
  );
}
