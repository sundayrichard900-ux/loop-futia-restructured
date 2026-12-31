import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Link, useLocalSearchParams } from 'expo-router';
import * as Linking from 'expo-linking';
import { StatusBar } from 'expo-status-bar';
import { supabase } from '../../../lib/supabase';
import { useAuth } from '../../../lib/auth';
import { Colors } from '@/constants/theme';
import { useAppearance } from '@/contexts/appearance-context';

type Palette = Record<keyof typeof Colors.light, string>;

export default function UpdatePasswordScreen() {
  const { colors: palette } = useAppearance();
  const s = createStyles(palette);
  const {
    code: codeParam,
    token_hash: tokenHashParam,
    type: typeParam,
  } = useLocalSearchParams<{ code?: string; token_hash?: string; type?: string }>();
  const url = Linking.useURL();
  const { updatePassword } = useAuth();
  const [ready, setReady] = useState(false);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    let active = true;

    const run = async () => {
      try {
        const parsed = url ? Linking.parse(url) : null;
        const query = parsed?.queryParams ?? {};
        const hash = url?.split('#')[1] ?? '';
        const hashParams = new URLSearchParams(hash);
        const accessToken = String(query.access_token ?? hashParams.get('access_token') ?? '');
        const refreshToken = String(query.refresh_token ?? hashParams.get('refresh_token') ?? '');
        const code = String(query.code ?? codeParam ?? '');
        const tokenHash = String(query.token_hash ?? tokenHashParam ?? '');
        const type = String(query.type ?? typeParam ?? '');

        if (code) {
          const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
          if (exchangeError) throw exchangeError;
        } else if (accessToken && refreshToken) {
          const { error: sessionError } = await supabase.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken,
          });
          if (sessionError) throw sessionError;
        } else if (tokenHash && type === 'recovery') {
          const { error: verificationError } = await supabase.auth.verifyOtp({
            token_hash: tokenHash,
            type: 'recovery',
          });
          if (verificationError) throw verificationError;
        } else {
          const { data, error: sessionError } = await supabase.auth.getSession();
          if (sessionError) throw sessionError;
          if (!data.session) {
            throw new Error('Open the password reset link from your email on this device. If it has expired, request a new link.');
          }
        }
      } catch (caughtError: unknown) {
        if (active) {
          setError(caughtError instanceof Error ? caughtError.message : 'The reset link could not be verified.');
        }
      } finally {
        if (active) setReady(true);
      }
    };

    void run();
    return () => {
      active = false;
    };
  }, [url, codeParam, tokenHashParam, typeParam]);

  const submit = async () => {
    if (password.length < 8) {
      setError('Use at least 8 characters.');
      return;
    }
    if (password !== confirm) {
      setError('The passwords do not match.');
      return;
    }

    setBusy(true);
    setError('');
    try {
      await updatePassword(password);
      setSaved(true);
    } catch (caughtError: unknown) {
      setError(caughtError instanceof Error ? caughtError.message : 'Password could not be updated.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={s.screen}>
      <StatusBar style={palette === Colors.dark ? "light" : "dark"} />
      <Text style={s.brand}>loop.</Text>
      <Text style={s.heading}>Choose a new password</Text>
      {!ready ? (
        <ActivityIndicator color={palette.primary} />
      ) : (
        <>
          <Text style={s.copy}>Enter and confirm your new password.</Text>
          <TextInput value={password} onChangeText={setPassword} secureTextEntry placeholder="New password" style={s.input} />
          <TextInput value={confirm} onChangeText={setConfirm} secureTextEntry placeholder="Confirm new password" style={s.input} />
          {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
          {saved && <Text style={s.success}>Your password has been updated.</Text>}
          {!saved && !error && (
            <Pressable onPress={submit} disabled={busy} style={s.button}>
              {busy ? <ActivityIndicator color="#fff" /> : <Text style={s.buttonText}>Update password</Text>}
            </Pressable>
          )}
          <Link href="/(auth)/sign-in" style={s.link}>Return to sign in</Link>
        </>
      )}
    </View>
  );
}

function createStyles(palette: Palette) {
  return StyleSheet.create({
    screen: { flex: 1, justifyContent: 'center', padding: 26, backgroundColor: palette.background },
    brand: { fontSize: 22, fontWeight: '900', color: palette.text },
    heading: { fontSize: 27, fontWeight: '800', color: palette.text, marginTop: 35, marginBottom: 20 },
    copy: { color: palette.textSecondary, fontSize: 14, marginBottom: 20 },
    input: { height: 52, borderWidth: 1, borderColor: palette.border, borderRadius: 10, backgroundColor: palette.backgroundElement, paddingHorizontal: 14, color: palette.text, marginBottom: 13 },
    error: { color: palette.danger, fontSize: 13, lineHeight: 19, marginTop: 5 },
    success: { color: palette.success, fontSize: 13, lineHeight: 19, marginTop: 10 },
    button: { height: 52, backgroundColor: palette.primaryAction, borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginTop: 20 },
    buttonText: { color: '#fff', fontWeight: '800' },
    link: { color: palette.primary, fontWeight: '700', textAlign: 'center', marginTop: 24 },
  });
}
