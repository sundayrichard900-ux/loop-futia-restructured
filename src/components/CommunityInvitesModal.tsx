import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Modal, Pressable, ScrollView, Share, View } from 'react-native';
import { ThemedText as Text } from './ThemedText';
import { X, Link2, Trash2, Clock, Users } from 'lucide-react-native';
import { createCommunityInvite, loadCommunityInvites, revokeCommunityInvite, type CommunityInvite } from '../../lib/communities';

type Props = {
  visible: boolean;
  communityId: string;
  communityName: string;
  colors: { background: string; surface: string; text: string; muted: string; border: string; primaryAction: string };
  onClose: () => void;
};

type MaxUses = '1' | '10' | '50' | 'unlimited';
type Expiry = '7' | '30' | 'never';

export function CommunityInvitesModal({ visible, communityId, communityName, colors, onClose }: Props) {
  const [invites, setInvites] = useState<CommunityInvite[]>([]);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [busyIds, setBusyIds] = useState<Record<string, boolean>>({});
  const [maxUses, setMaxUses] = useState<MaxUses>('10');
  const [expiry, setExpiry] = useState<Expiry>('7');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const refresh = useCallback(async () => {
    setLoading(true);
    setError('');
    try { setInvites(await loadCommunityInvites(communityId)); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Invites could not be loaded.'); }
    finally { setLoading(false); }
  }, [communityId]);

  useEffect(() => {
    if (!visible) return;
    const frame = requestAnimationFrame(() => { void refresh(); });
    return () => cancelAnimationFrame(frame);
  }, [visible, refresh]);

  const create = async () => {
    if (creating) return;
    setCreating(true);
    setError('');
    setNotice('');
    try {
      const max = maxUses === 'unlimited' ? null : Number(maxUses);
      const expiresAt = expiry === 'never' ? null :
        new Date(Date.now() + Number(expiry) * 24 * 60 * 60 * 1000).toISOString();
      const token = await createCommunityInvite(communityId, max, expiresAt);
      await refresh();
      const result = await Share.share({
        message: 'Join ' + communityName + ' on LOOP: loop:///?communityInvite=' + token,
      });
      setNotice(result.action === Share.sharedAction ? 'Invite shared. The token is stored securely and cannot be viewed again.' : 'Invite created. Share it while this screen is open; the token is not stored in readable form.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Invite could not be created.');
    } finally {
      setCreating(false);
    }
  };

  const revoke = (invite: CommunityInvite) => {
    Alert.alert('Revoke invite?', 'Anyone with this invite link will no longer be able to use it.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Revoke', style: 'destructive', onPress: () => { void (async () => {
        setBusyIds(current => ({ ...current, [invite.id]: true }));
        setError('');
        setNotice('');
        try {
          await revokeCommunityInvite(invite.id);
          setInvites(current => current.filter(item => item.id !== invite.id));
          setNotice('Invite revoked.');
        } catch (cause) {
          setError(cause instanceof Error ? cause.message : 'Invite could not be revoked.');
        } finally {
          setBusyIds(current => ({ ...current, [invite.id]: false }));
        }
      })(); } },
    ]);
  };

  const optionStyle = (selected: boolean) => ({
    paddingHorizontal: 10, paddingVertical: 8, borderRadius: 8, borderWidth: 1,
    borderColor: selected ? colors.primaryAction : colors.border,
    backgroundColor: selected ? colors.surface : 'transparent',
  });

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: colors.background, paddingTop: 24 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, paddingBottom: 14, borderBottomWidth: 1, borderColor: colors.border }}>
          <View>
            <Text style={{ color: colors.text, fontSize: 19, fontWeight: '800' }}>Invite links</Text>
            <Text style={{ color: colors.muted, fontSize: 11, marginTop: 3 }}>{communityName}</Text>
          </View>
          <Pressable onPress={onClose} hitSlop={12}><X size={22} color={colors.text} /></Pressable>
        </View>
        <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 36 }}>
          <View style={{ padding: 14, borderRadius: 13, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border }}>
            <Text style={{ color: colors.text, fontSize: 14, fontWeight: '800' }}>Create an invite</Text>
            <Text style={{ color: colors.muted, fontSize: 11, marginTop: 5 }}>Invite links can be limited and revoked at any time.</Text>
            <Text style={{ color: colors.text, fontSize: 11, fontWeight: '700', marginTop: 15 }}>Maximum uses</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 8 }}>
              {(['1','10','50','unlimited'] as MaxUses[]).map(value => (
                <Pressable key={value} onPress={() => setMaxUses(value)} style={optionStyle(maxUses === value)}>
                  <Text style={{ color: maxUses === value ? colors.primaryAction : colors.text, fontSize: 11, fontWeight: '700' }}>{value === 'unlimited' ? 'No limit' : value}</Text>
                </Pressable>
              ))}
            </View>
            <Text style={{ color: colors.text, fontSize: 11, fontWeight: '700', marginTop: 15 }}>Link expiry</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 8 }}>
              {(['7','30','never'] as Expiry[]).map(value => (
                <Pressable key={value} onPress={() => setExpiry(value)} style={optionStyle(expiry === value)}>
                  <Text style={{ color: expiry === value ? colors.primaryAction : colors.text, fontSize: 11, fontWeight: '700' }}>{value === 'never' ? 'Never' : value + ' days'}</Text>
                </Pressable>
              ))}
            </View>
            <Pressable onPress={() => void create()} disabled={creating}
              style={{ marginTop: 17, backgroundColor: colors.primaryAction, borderRadius: 10, padding: 13, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, opacity: creating ? 0.55 : 1 }}>
              {creating ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Link2 size={16} color="#FFFFFF" />}
              <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '800' }}>{creating ? 'Creating invite…' : 'Create and share invite'}</Text>
            </Pressable>
          </View>

          {error ? <Text accessibilityRole="alert" style={{ color: '#D94848', fontSize: 12, marginTop: 12 }}>{error}</Text> : null}
          {notice ? <Text accessibilityRole="status" style={{ color: colors.primaryAction, fontSize: 12, marginTop: 12 }}>{notice}</Text> : null}
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 22, marginBottom: 8 }}>
            <Text style={{ color: colors.text, fontSize: 14, fontWeight: '800' }}>Existing invites</Text>
            <Pressable onPress={() => void refresh()}><Text style={{ color: colors.primaryAction, fontSize: 11, fontWeight: '700' }}>Refresh</Text></Pressable>
          </View>
          {loading ? <ActivityIndicator color={colors.primaryAction} style={{ marginTop: 16 }} /> : null}
          {invites.map(invite => {
            const expired = !!invite.expiresAt && new Date(invite.expiresAt).getTime() <= Date.now();
            const exhausted = invite.maxUses !== null && invite.uses >= invite.maxUses;
            const status = expired ? 'Expired' : exhausted ? 'Limit reached' : 'Active';
            return (
              <View key={invite.id} style={{ padding: 12, borderRadius: 11, borderWidth: 1, borderColor: colors.border, marginTop: 9 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <Text style={{ color: colors.text, fontSize: 12, fontWeight: '800' }}>{status}</Text>
                  <Text style={{ color: colors.muted, fontSize: 10 }}>{invite.uses}/{invite.maxUses ?? '∞'} uses</Text>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 }}>
                  <Users size={13} color={colors.muted} />
                  <Text style={{ color: colors.muted, fontSize: 10 }}>Created {new Date(invite.createdAt).toLocaleDateString()}</Text>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 6 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Clock size={13} color={colors.muted} />
                    <Text style={{ color: colors.muted, fontSize: 10 }}>{invite.expiresAt ? 'Expires ' + new Date(invite.expiresAt).toLocaleDateString() : 'No expiry'}</Text>
                  </View>
                  <Pressable onPress={() => revoke(invite)} disabled={!!busyIds[invite.id]} style={{ flexDirection: 'row', alignItems: 'center', gap: 5, padding: 6 }}>
                    {busyIds[invite.id] ? <ActivityIndicator size="small" color="#D94848" /> : <Trash2 size={13} color="#D94848" />}
                    <Text style={{ color: '#D94848', fontSize: 10, fontWeight: '700' }}>Revoke</Text>
                  </Pressable>
                </View>
              </View>
            );
          })}
          {!loading && invites.length === 0 ? <Text style={{ color: colors.muted, textAlign: 'center', marginTop: 22, fontSize: 11 }}>No invite links have been created.</Text> : null}
        </ScrollView>
      </View>
    </Modal>
  );
}
