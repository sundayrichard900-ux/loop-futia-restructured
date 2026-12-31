import React, { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Link } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Colors } from '@/constants/theme';
import { useAppearance } from '@/contexts/appearance-context';
import { useAuth } from '../../../lib/auth';

type Palette = Record<keyof typeof Colors.light, string>;

export default function ForgotPasswordScreen() {
  const { colors: palette } = useAppearance();
  const s = createStyles(palette);
  const { requestPasswordReset } = useAuth();
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const submit = async () => {
    const value = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
      setError('Enter a valid email address.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await requestPasswordReset(value, 'loop://update-password');
      setSent(true);
    } catch (caughtError: unknown) {
      setError(caughtError instanceof Error ? caughtError.message : 'Could not send the reset email.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <View style={s.screen}>
      <StatusBar style={palette === Colors.dark ? 'light' : 'dark'} />
      <Text style={s.brand}>loop.</Text>
      <Text style={s.heading}>Reset your password</Text>
      <Text style={s.copy}>Enter the email address linked to your LOOP account. We will send a reset link.</Text>
      <Text style={s.label}>Email address</Text>
      <TextInput value={email} onChangeText={setEmail} style={s.input} placeholder="you@example.com" placeholderTextColor={palette.textSecondary} autoCapitalize="none" keyboardType="email-address" />
      {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
      {sent && <Text style={s.success}>If the address is registered, a reset email has been sent. Open it on this device.</Text>}
      <Pressable onPress={submit} disabled={busy || sent} style={s.button}>
        {busy ? <ActivityIndicator color="#fff" /> : <Text style={s.buttonText}>{sent ? 'Email requested' : 'Send reset link'}</Text>}
      </Pressable>
      <Link href="/(auth)/sign-in" style={s.link}>Back to sign in</Link>
    </View>
  );
}

function createStyles(palette: Palette) {
  return StyleSheet.create({
    screen: { flex: 1, justifyContent: 'center', padding: 26, backgroundColor: palette.background },
    brand: { fontSize: 22, fontWeight: '900', color: palette.text },
    heading: { fontSize: 27, fontWeight: '800', color: palette.text, marginTop: 35 },
    copy: { fontSize: 14, lineHeight: 21, color: palette.textSecondary, marginTop: 9, marginBottom: 25 },
    label: { color: palette.text, fontSize: 13, fontWeight: '700', marginBottom: 8 },
    input: { height: 52, borderWidth: 1, borderColor: palette.border, borderRadius: 10, backgroundColor: palette.backgroundElement, paddingHorizontal: 14, color: palette.text },
    error: { color: palette.danger, marginTop: 12, fontSize: 13 },
    success: { color: palette.success, marginTop: 12, fontSize: 13, lineHeight: 19 },
    button: { height: 52, backgroundColor: palette.primaryAction, borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginTop: 22 },
    buttonText: { color: '#fff', fontWeight: '800' },
    link: { color: palette.primary, fontWeight: '700', textAlign: 'center', marginTop: 24 },
  });
}
