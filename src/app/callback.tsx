import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import * as Linking from 'expo-linking';
import { StatusBar } from 'expo-status-bar';
import { supabase } from '../../lib/supabase';
import { ensureProfileFromUser } from '../../lib/auth';
import { Colors } from '@/constants/theme';
import { useAppearance } from '@/contexts/appearance-context';

type Palette = Record<keyof typeof Colors.light, string>;

type CallbackStatus = 'loading' | 'success' | 'error';

export default function AuthCallbackScreen() {
  const { colors: palette } = useAppearance();
  const styles = createStyles(palette);
  const params = useLocalSearchParams<{
    code?: string;
    token_hash?: string;
    type?: string;
    error_description?: string;
  }>();
  const { code: codeParam, token_hash: tokenHashParam, type: typeParam, error_description: errorDescriptionParam } = params;

  const url = Linking.useURL();
  const [status, setStatus] = useState<CallbackStatus>('loading');
  const [message, setMessage] = useState('Verifying your link…');

  useEffect(() => {
    let active = true;
    let redirectTimer: ReturnType<typeof setTimeout> | undefined;

    const run = async () => {
      try {
        const parsed = url ? Linking.parse(url) : null;
        const query = parsed?.queryParams ?? {};

        const hash = url?.split('#')[1] ?? '';
        const hashParams = new URLSearchParams(hash);

        const code = String(query.code ?? codeParam ?? '');
        const token = String(query.token_hash ?? tokenHashParam ?? '');
        const type = String(query.type ?? typeParam ?? '');
        const accessToken = String(
          query.access_token ?? hashParams.get('access_token') ?? ''
        );
        const refreshToken = String(
          query.refresh_token ?? hashParams.get('refresh_token') ?? ''
        );
        const providerError = String(
          query.error_description ?? errorDescriptionParam ?? hashParams.get('error_description') ?? ''
        );

        if (providerError) throw new Error(providerError);

        if (code) {
          const { error } = await supabase.auth.exchangeCodeForSession(code);
          if (error) throw error;
        } else if (token && type) {
          const allowedTypes = [
            'signup',
            'email',
            'magiclink',
            'recovery',
            'invite',
            'email_change',
          ];

          if (!allowedTypes.includes(type)) {
            throw new Error('This confirmation link type is not supported.');
          }

          const { error } = await supabase.auth.verifyOtp({
            token_hash: token,
            type: type as any,
          });

          if (error) throw error;
        } else if (accessToken && refreshToken) {
          const { error } = await supabase.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken,
          });

          if (error) throw error;
        } else {
          throw new Error(
            'This confirmation link is incomplete or expired. Request a new email and try again.'
          );
        }

        const { data: userData, error: userError } = await supabase.auth.getUser();

        if (userError) throw userError;
        if (!userData.user) {
          throw new Error('The link was processed, but no account session was found.');
        }

        await ensureProfileFromUser(userData.user);

        if (active) {
          setStatus('success');
          setMessage('Your email has been confirmed. Opening LOOP…');

          redirectTimer = setTimeout(() => {
            if (active) router.replace('/');
          }, 900);
        }
      } catch (error: unknown) {
        if (!active) return;

        const errorMessage = error instanceof Error
          ? error.message
          : 'Could not verify this link.';

        setStatus('error');
        setMessage(errorMessage);
      }
    };

    run();

    return () => {
      active = false;
      if (redirectTimer) clearTimeout(redirectTimer);
    };
  }, [
    url,
    codeParam,
    tokenHashParam,
    typeParam,
    errorDescriptionParam,
  ]);

  return (
    <View style={styles.screen}>
      <StatusBar style={palette === Colors.dark ? "light" : "dark"} />

      {status === 'loading' && <ActivityIndicator color={palette.primary} size="large" />}
      {status === 'success' && (
        <View style={styles.successMark}>
          <Text style={styles.successMarkText}>✓</Text>
        </View>
      )}
      {status === 'error' && (
        <View style={styles.errorMark}>
          <Text style={styles.errorMarkText}>!</Text>
        </View>
      )}

      <Text style={styles.brand}>loop.</Text>
      <Text style={styles.message}>{message}</Text>

      {status === 'error' && (
        <View style={styles.actions}>
          <Pressable
            style={styles.primaryButton}
            onPress={() => router.replace('/(auth)/sign-in')}
          >
            <Text style={styles.primaryButtonText}>Go to sign in</Text>
          </Pressable>

          <Pressable
            style={styles.secondaryButton}
            onPress={() => router.replace('/')}
          >
            <Text style={styles.secondaryButtonText}>Return home</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

function createStyles(palette: Palette) {
  return StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: palette.background,
      alignItems: 'center',
      justifyContent: 'center',
      padding: 28,
    },
    brand: {
      fontSize: 24,
      fontWeight: '900',
      color: palette.text,
      marginTop: 18,
    },
    message: {
      fontSize: 14,
      lineHeight: 21,
      color: palette.textSecondary,
      textAlign: 'center',
      marginTop: 12,
    },
    successMark: {
      width: 44,
      height: 44,
      borderRadius: 22,
      backgroundColor: palette.surfaceAlt,
      alignItems: 'center',
      justifyContent: 'center',
    },
    successMarkText: {
      color: palette.success,
      fontSize: 25,
      fontWeight: '700',
    },
    errorMark: {
      width: 44,
      height: 44,
      borderRadius: 22,
      backgroundColor: palette.surfaceAlt,
      alignItems: 'center',
      justifyContent: 'center',
    },
    errorMarkText: {
      color: palette.danger,
      fontSize: 25,
      fontWeight: '700',
    },
    actions: {
      width: '100%',
      marginTop: 28,
      gap: 12,
    },
    primaryButton: {
      backgroundColor: palette.primaryAction,
      paddingVertical: 14,
      borderRadius: 10,
      alignItems: 'center',
    },
    primaryButtonText: {
      color: '#FFFFFF',
      fontSize: 15,
      fontWeight: '700',
    },
    secondaryButton: {
      paddingVertical: 12,
      alignItems: 'center',
    },
    secondaryButtonText: {
      color: palette.primary,
      fontSize: 14,
      fontWeight: '600',
    },
  });
}
