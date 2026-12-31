import React, { useEffect, useState, useCallback } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, View } from 'react-native';
import { ThemedText as Text } from './ThemedText';
import { Check } from 'lucide-react-native';
import { LOOP_INTERESTS, loadUserInterests, saveUserInterests, skipInterestOnboarding } from '../../lib/onboarding';

type Props = {
  visible: boolean; userId: string;
  colors: { background: string; surface: string; text: string; muted: string; border: string; primaryAction: string; primaryTint: string };
  onComplete: () => void;
};
export function InterestOnboardingModal({ visible, userId, colors, onComplete }: Props) {
  const [selected, setSelected] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    await Promise.resolve();
    setLoading(true);
    setError('');
    try { setSelected(await loadUserInterests(userId)); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Interests could not be loaded.'); }
    finally { setLoading(false); }
  },[userId]);
  useEffect(() => {
    if (!visible) return;
    const timer = setTimeout(() => { void load(); },0);
    return () => clearTimeout(timer);
  },[visible,load]);
  const toggle = (value: string) => setSelected(current => current.includes(value) ? current.filter(item => item!==value) : [...current,value]);
  const skip = async () => {
    setSaving(true); setError('');
    try { await skipInterestOnboarding(); onComplete(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not complete onboarding.'); }
    finally { setSaving(false); }
  };
  const save = async () => {
    setSaving(true); setError('');
    try { await saveUserInterests(selected); onComplete(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Interests could not be saved.'); }
    finally { setSaving(false); }
  };
  return <Modal visible={visible} animationType="slide" onRequestClose={() => void skip()}>
    <View style={{ flex:1, backgroundColor:colors.background, paddingTop:32 }}>
      <View style={{ paddingHorizontal:22 }}>
        <Text style={{ color:colors.primaryAction, fontSize:10, fontWeight:'800', letterSpacing:1.2 }}>WELCOME TO LOOP</Text>
        <Text style={{ color:colors.text, fontSize:26, fontWeight:'800', marginTop:10 }}>What are you into?</Text>
        <Text style={{ color:colors.muted, fontSize:13, lineHeight:20, marginTop:8 }}>Choose at least three interests. We’ll use them to shape your discovery feed. You can change them later.</Text>
      </View>
      {loading ? <ActivityIndicator color={colors.primaryAction} style={{ marginTop:24 }} /> : null}
      <ScrollView contentContainerStyle={{ padding:22, flexDirection:'row', flexWrap:'wrap', gap:9 }}>
        {LOOP_INTERESTS.map(value => {
          const active=selected.includes(value);
          return <Pressable key={value} onPress={() => toggle(value)} style={{ flexDirection:'row', alignItems:'center', gap:6, paddingHorizontal:13, paddingVertical:11, borderRadius:20, borderWidth:1, borderColor:active?colors.primaryAction:colors.border, backgroundColor:active?colors.primaryTint:colors.surface }}>
            {active ? <Check size={14} color={colors.primaryAction} /> : null}
            <Text style={{ color:colors.text, fontSize:12, fontWeight:active?'800':'600' }}>{value}</Text>
          </Pressable>;
        })}
      </ScrollView>
      <View style={{ padding:22, borderTopWidth:1, borderColor:colors.border }}>
        <Text style={{ color:colors.muted, fontSize:11, marginBottom:10 }}>{selected.length} selected · minimum 3</Text>
        {error ? <Text style={{ color:'#D94848', fontSize:12, marginBottom:10 }}>{error}</Text> : null}
        <Pressable onPress={() => void save()} disabled={selected.length<3 || saving || loading} style={{ backgroundColor:colors.primaryAction, opacity:selected.length<3 || saving || loading?0.45:1, borderRadius:12, padding:15, alignItems:'center' }}>
          {saving ? <ActivityIndicator color="#FFFFFF" /> : <Text style={{ color:'#FFFFFF', fontWeight:'800' }}>Continue</Text>}
        </Pressable>
        <Pressable onPress={() => void skip()} disabled={saving} style={{ padding:12, alignItems:'center' }}><Text style={{ color:colors.muted, fontSize:12 }}>Skip for now</Text></Pressable>
      </View>
    </View>
  </Modal>;
}
