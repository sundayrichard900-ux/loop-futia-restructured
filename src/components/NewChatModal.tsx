import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, View } from 'react-native';
import { ThemedText as Text, ThemedTextInput as TextInput } from './ThemedText';
import { Search, X, Check } from 'lucide-react-native';
import { Avatar } from './Avatar';
import { createConversation, searchPeople, type PersonResult } from '../../lib/messaging';

type Props = {
  visible: boolean;
  userId: string;
  colors: { background: string; surface: string; text: string; muted: string; border: string; primary: string; primaryAction: string };
  onClose: () => void;
  onCreated: (conversationId: string) => void;
};
export function NewChatModal({ visible, userId, colors, onClose, onCreated }: Props) {
  const [query, setQuery] = useState('');
  const [people, setPeople] = useState<PersonResult[]>([]);
  const [selected, setSelected] = useState<PersonResult[]>([]);
  const [groupTitle, setGroupTitle] = useState('');
  const [loading, setLoading] = useState(false);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!visible || query.trim().length < 2) return;
    let active = true;
    const timer = setTimeout(async () => {
      setSearching(true);
      try { const result = await searchPeople(query, userId); if (active) setPeople(result); }
      catch (reason) { if (active) setError(reason instanceof Error ? reason.message : 'People search failed.'); }
      finally { if (active) setSearching(false); }
    }, 250);
    return () => { active = false; clearTimeout(timer); };
  }, [query, userId, visible]);
  const toggle = (person: PersonResult) => {
    setSelected(current => current.some(item => item.id === person.id)
      ? current.filter(item => item.id !== person.id) : [...current, person]);
  };
  const start = async () => {
    if (!selected.length) return;
    setLoading(true); setError('');
    try {
      const kind = selected.length > 1 ? 'group' : 'direct';
      const id = await createConversation(kind, selected.map(person => person.id), kind === 'group' ? groupTitle.trim() : undefined);
      setQuery(''); setSelected([]); setGroupTitle(''); onCreated(id);
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not start this chat.'); }
    finally { setLoading(false); }
  };
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: colors.background, paddingTop: 22 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, paddingBottom: 16 }}>
          <Text style={{ color: colors.text, fontSize: 20, fontWeight: '800' }}>New chat</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Close new chat" onPress={onClose} hitSlop={8} style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}><X color={colors.text} size={22} /></Pressable>
        </View>
        <View style={{ marginHorizontal: 18, flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12 }}>
          <Search color={colors.muted} size={18} />
          <TextInput value={query} onChangeText={setQuery} placeholder="Search by name or username" placeholderTextColor={colors.muted} style={{ flex: 1, color: colors.text, padding: 13 }} autoCapitalize="none" />
        </View>
        {selected.length > 1 && (
          <TextInput value={groupTitle} onChangeText={setGroupTitle} placeholder="Group name" placeholderTextColor={colors.muted}
            style={{ margin: 18, padding: 13, borderWidth: 1, borderColor: colors.border, borderRadius: 10, color: colors.text }} />
        )}
        {selected.length > 0 && (
          <ScrollView horizontal style={{ maxHeight: 78, marginTop: 10 }} contentContainerStyle={{ paddingHorizontal: 18, gap: 12 }}>
            {selected.map(person => <Pressable key={person.id} onPress={() => toggle(person)} style={{ alignItems: 'center', width: 58 }}>
              <Avatar name={person.displayName} imageUrl={person.avatarUrl} size={42} />
              <Text numberOfLines={1} style={{ color: colors.muted, fontSize: 10, marginTop: 4 }}>{person.displayName}</Text>
            </Pressable>)}
          </ScrollView>
        )}
        {searching && <ActivityIndicator color={colors.primary} style={{ marginTop: 20 }} />}
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 18, paddingTop: 10, paddingBottom: 24 }}>
          {people.map(person => {
            const isSelected = selected.some(item => item.id === person.id);
            return <Pressable key={person.id} onPress={() => toggle(person)} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 12, borderBottomWidth: 1, borderColor: colors.border, gap: 12 }}>
              <Avatar name={person.displayName} imageUrl={person.avatarUrl} size={44} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.text, fontWeight: '700' }}>{person.displayName}</Text>
                <Text style={{ color: colors.muted, fontSize: 12, marginTop: 3 }}>@{person.username}</Text>
              </View>
              {isSelected ? <Check color={colors.primary} size={20} /> : <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: 1, borderColor: colors.border }} />}
            </Pressable>;
          })}
          {!searching && query.trim().length >= 2 && people.length === 0 && <Text style={{ color: colors.muted, textAlign: 'center', marginTop: 28 }}>No matching accounts.</Text>}
          {error ? <Text style={{ color: '#D94848', marginTop: 12 }}>{error}</Text> : null}
        </ScrollView>
        <View style={{ padding: 18, borderTopWidth: 1, borderColor: colors.border }}>
          <Pressable onPress={start} disabled={!selected.length || loading || (selected.length > 1 && !groupTitle.trim())}
            style={{ backgroundColor: colors.primaryAction, opacity: !selected.length || loading || (selected.length > 1 && !groupTitle.trim()) ? 0.45 : 1, padding: 15, borderRadius: 12, alignItems: 'center' }}>
            {loading ? <ActivityIndicator color="#FFFFFF" /> : <Text style={{ color: '#FFFFFF', fontWeight: '800' }}>{selected.length > 1 ? 'Create group' : 'Start chat'}</Text>}
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}
