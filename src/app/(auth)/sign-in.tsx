import React, { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Link, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Colors } from '@/constants/theme';
import { useAppearance } from '@/contexts/appearance-context';
import { useAuth } from '../../../lib/auth';

type Palette = Record<keyof typeof Colors.light, string>;

export default function SignInScreen() {
  const { colors: palette } = useAppearance();
  const s = createStyles(palette);
  const { signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submit = async () => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) { setError('Enter your email address and password.'); return; }
    setBusy(true); setError('');
    try { await signIn({ email: cleanEmail, password }); router.replace('/'); }
    catch (e: any) { setError(e?.message || 'Sign in failed. Check your details and try again.'); }
    finally { setBusy(false); }
  };
  return (
    <KeyboardAvoidingView style={s.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <StatusBar style={palette === Colors.dark ? 'light' : 'dark'} />
      <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
        <View style={s.mark}><Text style={s.markText}>L</Text></View>
        <Text style={s.brand}>loop.</Text>
        <Text style={s.heading}>Welcome back</Text>
        <Text style={s.copy}>Sign in to continue to LOOP.</Text>
        <Text style={s.label}>Email address</Text>
        <TextInput value={email} onChangeText={setEmail} style={s.input} placeholder="you@example.com" placeholderTextColor={palette.textSecondary} autoCapitalize="none" autoComplete="email" keyboardType="email-address" />
        <Text style={s.label}>Password</Text>
        <TextInput value={password} onChangeText={setPassword} style={s.input} placeholder="Enter your password" placeholderTextColor={palette.textSecondary} secureTextEntry autoComplete="current-password" onSubmitEditing={submit} />
        <Link href="/(auth)/forgot-password" style={s.forgot}>Forgot password?</Link>
        {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
        <Pressable onPress={submit} disabled={busy} style={[s.button, busy && s.disabled]}>{busy ? <ActivityIndicator color="#fff" /> : <Text style={s.buttonText}>Sign in</Text>}</Pressable>
        <View style={s.footer}><Text style={s.muted}>New to LOOP? </Text><Link href="/(auth)/sign-up" style={s.link}>Create an account</Link></View>
        <Text style={s.note}>LOOP is a global social platform open to everyone.</Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function createStyles(palette: Palette) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: palette.background },
    content: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 26, paddingVertical: 40 },
    mark: { width: 42, height: 42, borderRadius: 12, backgroundColor: palette.primary, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
    markText: { color: '#fff', fontSize: 25, fontWeight: '900' },
    brand: { color: palette.text, fontSize: 21, fontWeight: '900' },
    heading: { color: palette.text, fontSize: 28, fontWeight: '800', marginTop: 38 },
    copy: { color: palette.textSecondary, fontSize: 14, lineHeight: 21, marginTop: 8, marginBottom: 30 },
    label: { color: palette.text, fontSize: 13, fontWeight: '700', marginBottom: 8, marginTop: 15 },
    input: { height: 52, borderWidth: 1, borderColor: palette.border, borderRadius: 10, backgroundColor: palette.backgroundElement, paddingHorizontal: 14, color: palette.text, fontSize: 15 },
    forgot: { color: palette.primary, fontSize: 13, fontWeight: '700', alignSelf: 'flex-end', marginTop: 13 },
    error: { color: palette.danger, fontSize: 13, lineHeight: 19, marginTop: 15 },
    button: { height: 52, backgroundColor: palette.primary, borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginTop: 25 },
    disabled: { opacity: .65 },
    buttonText: { color: '#fff', fontSize: 15, fontWeight: '800' },
    footer: { flexDirection: 'row', justifyContent: 'center', marginTop: 26 },
    muted: { color: palette.textSecondary, fontSize: 13 },
    link: { color: palette.primary, fontSize: 13, fontWeight: '800' },
    note: { color: palette.textSecondary, textAlign: 'center', fontSize: 11, lineHeight: 17, marginTop: 30 },
  });
}
