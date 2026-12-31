import React, { useState } from 'react';
import { ActivityIndicator, Modal, Pressable, View } from 'react-native';
import { ThemedText as Text, ThemedTextInput as TextInput } from './ThemedText';
import { Plus, X } from 'lucide-react-native';
import { createCommunity, type CommunityPrivacy } from '../../lib/communities';

type Props = {
  visible: boolean;
  colors: { background: string; surface: string; text: string; muted: string; border: string; primaryAction: string };
  onClose: () => void;
  onCreated: () => void;
};
export function CommunityCreateModal({ visible, colors, onClose, onCreated }: Props) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('General');
  const [privacy, setPrivacy] = useState<CommunityPrivacy>('open');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const submit = async () => {
    if (name.trim().length < 2) return;
    setLoading(true); setError('');
    try {
      await createCommunity({ name, description, category, privacy });
      setName(''); setDescription(''); setCategory('General'); setPrivacy('open'); onCreated();
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Community creation failed.'); }
    finally { setLoading(false); }
  };
  const field = { color: colors.text, backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 10, padding: 13, marginTop: 12 } as const;
  return <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
    <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: '#0007' }}>
      <View style={{ backgroundColor: colors.background, borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 20, paddingBottom: 30 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={{ color: colors.text, fontSize: 20, fontWeight: '800' }}>Create a community</Text>
          <Pressable onPress={onClose} hitSlop={12}><X color={colors.text} size={22} /></Pressable>
        </View>
        <TextInput value={name} onChangeText={setName} placeholder="Community name" placeholderTextColor={colors.muted} maxLength={70} style={field} />
        <TextInput value={description} onChangeText={setDescription} placeholder="What is this community about?" placeholderTextColor={colors.muted} maxLength={500} multiline style={[field,{minHeight:76,textAlignVertical:'top'}]} />
        <TextInput value={category} onChangeText={setCategory} placeholder="Category" placeholderTextColor={colors.muted} maxLength={40} style={field} />
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
          {(['open','private'] as CommunityPrivacy[]).map(value => <Pressable key={value} onPress={() => setPrivacy(value)} style={{ flex: 1, padding: 12, borderRadius: 10, borderWidth: 1, borderColor: privacy===value ? colors.primaryAction : colors.border, backgroundColor: privacy===value ? colors.surface : 'transparent' }}>
            <Text style={{ color: colors.text, fontWeight: '700', textTransform: 'capitalize' }}>{value}</Text>
            <Text style={{ color: colors.muted, fontSize: 11, marginTop: 4 }}>{value==='open' ? 'Anyone can join' : 'People request access'}</Text>
          </Pressable>)}
        </View>
        {error ? <Text style={{ color: '#D94848', marginTop: 10 }}>{error}</Text> : null}
        <Pressable onPress={submit} disabled={name.trim().length<2 || loading} style={{ backgroundColor: colors.primaryAction, opacity: name.trim().length<2 || loading ? 0.45 : 1, padding: 15, borderRadius: 12, alignItems: 'center', marginTop: 18 }}>
          {loading ? <ActivityIndicator color="#FFFFFF" /> : <Text style={{ color: '#FFFFFF', fontWeight: '800' }}>Create community</Text>}
        </Pressable>
      </View>
    </View>
  </Modal>;
}

type TriggerProps = {
  colors: Props['colors'];
  onCreated: () => void | Promise<void>;
};

export function CommunityCreateTrigger({ colors, onCreated }: TriggerProps) {
  const [visible, setVisible] = useState(false);
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Create a community"
        onPress={() => setVisible(true)}
        style={{ backgroundColor: colors.primaryAction, paddingHorizontal: 13, paddingVertical: 11, borderRadius: 9, flexDirection: 'row', alignItems: 'center', gap: 6 }}
      >
        <Plus size={16} color="#FFFFFF" />
        <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 12 }}>Create</Text>
      </Pressable>
      <CommunityCreateModal
        visible={visible}
        colors={colors}
        onClose={() => setVisible(false)}
        onCreated={() => {
          setVisible(false);
          void onCreated();
        }}
      />
    </>
  );
}
