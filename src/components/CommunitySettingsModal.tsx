import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, View } from 'react-native';
import { ThemedText as Text, ThemedTextInput as TextInput } from './ThemedText';
import { X } from 'lucide-react-native';
import { updateCommunityDetails, type Community } from '../../lib/communities';

type Props = {
  visible: boolean;
  community: Community;
  colors: { background: string; surface: string; text: string; muted: string; border: string; primaryAction: string };
  onClose: () => void;
  onSaved: () => void;
};

export function CommunitySettingsModal({ visible, community, colors, onClose, onSaved }: Props) {
  const [name, setName] = useState(community.name);
  const [description, setDescription] = useState(community.description);
  const [category, setCategory] = useState(community.category);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (!visible) return;
    const frame = requestAnimationFrame(() => {
      setName(community.name);
      setDescription(community.description);
      setCategory(community.category);
      setError('');
      setNotice('');
    });
    return () => cancelAnimationFrame(frame);
  }, [visible, community.id, community.name, community.description, community.category]);

  const save = async () => {
    if (saving || name.trim().length < 2) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await updateCommunityDetails(community.id, { name, description, category });
      setNotice('Community details saved.');
      onSaved();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Community details could not be saved.');
    } finally {
      setSaving(false);
    }
  };

  const field = { color: colors.text, backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 10, padding: 13, marginTop: 12 } as const;

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: '#0007' }}>
        <View style={{ maxHeight: '90%', backgroundColor: colors.background, borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 20, paddingBottom: 30 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <View>
              <Text style={{ color: colors.text, fontSize: 20, fontWeight: '800' }}>Community settings</Text>
              <Text style={{ color: colors.muted, fontSize: 11, marginTop: 3 }}>Owner controls</Text>
            </View>
            <Pressable onPress={onClose} hitSlop={12}><X size={22} color={colors.text} /></Pressable>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled">
            <Text style={{ color: colors.muted, fontSize: 11, marginTop: 18 }}>Community name</Text>
            <TextInput value={name} onChangeText={setName} maxLength={70}
              placeholder="Community name" placeholderTextColor={colors.muted} style={field} />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 }}>
              <Text style={{ color: colors.muted, fontSize: 10 }}>2–70 characters</Text>
              <Text style={{ color: colors.muted, fontSize: 10 }}>{name.length}/70</Text>
            </View>
            <Text style={{ color: colors.muted, fontSize: 11, marginTop: 16 }}>Description</Text>
            <TextInput value={description} onChangeText={setDescription} maxLength={500} multiline
              placeholder="Describe the purpose of this community" placeholderTextColor={colors.muted}
              style={[field,{ minHeight: 100, textAlignVertical: 'top' }]} />
            <Text style={{ color: colors.muted, fontSize: 10, textAlign: 'right', marginTop: 5 }}>{description.length}/500</Text>
            <Text style={{ color: colors.muted, fontSize: 11, marginTop: 16 }}>Category</Text>
            <TextInput value={category} onChangeText={setCategory} maxLength={40}
              placeholder="Category" placeholderTextColor={colors.muted} style={field} />
            <View style={{ marginTop: 16, padding: 12, borderRadius: 10, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border }}>
              <Text style={{ color: colors.text, fontSize: 12, fontWeight: '700' }}>Privacy: {community.privacy}</Text>
              <Text style={{ color: colors.muted, fontSize: 11, lineHeight: 17, marginTop: 5 }}>
                Privacy cannot be changed here. Changing a private community to open could expose existing member-only discussions and media.
              </Text>
            </View>
            {error ? <Text accessibilityRole="alert" style={{ color: '#D94848', fontSize: 12, marginTop: 12 }}>{error}</Text> : null}
            {notice ? <Text accessibilityRole="status" style={{ color: colors.primaryAction, fontSize: 12, marginTop: 12 }}>{notice}</Text> : null}
            <Pressable onPress={() => void save()} disabled={saving || name.trim().length < 2}
              style={{ backgroundColor: colors.primaryAction, opacity: saving || name.trim().length < 2 ? 0.5 : 1, padding: 15, borderRadius: 12, alignItems: 'center', marginTop: 18 }}>
              {saving ? <ActivityIndicator color="#FFFFFF" /> : <Text style={{ color: '#FFFFFF', fontWeight: '800' }}>Save changes</Text>}
            </Pressable>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
