import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Link, router } from 'expo-router';
import * as Linking from 'expo-linking';
import { StatusBar } from 'expo-status-bar';
import { useAuth } from '../../../lib/auth';
import { PRIVACY_POLICY_VERSION, TERMS_OF_SERVICE_VERSION } from '@/constants/legalDocuments';

import { Colors } from '@/constants/theme';
import { useAppearance } from '@/contexts/appearance-context';

type Palette = Record<keyof typeof Colors.light, string>;

export default function SignUpScreen() {
  const { colors: palette } = useAppearance();
  const s = createStyles(palette);
  const { signUp } = useAuth();
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [privacyAcknowledged, setPrivacyAcknowledged] = useState(false);
  const [minimumAgeConfirmed, setMinimumAgeConfirmed] = useState(false);
  const [analyticsEnabled, setAnalyticsEnabled] = useState(false);
  const [personalizationEnabled, setPersonalizationEnabled] = useState(false);
  const [marketingEnabled, setMarketingEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const submit = async () => {
    const cleanName = name.trim();
    const cleanUsername = username.trim().toLowerCase();
    const cleanEmail = email.trim().toLowerCase();

    if (cleanName.length < 1 || cleanName.length > 60) {
      setError('Enter a name between 1 and 60 characters.');
      return;
    }
    if (!/^[a-z0-9_]{3,24}$/.test(cleanUsername)) {
      setError('Username must be 3–24 characters: lowercase letters, numbers or underscores.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Enter a valid email address.');
      return;
    }
    if (password.length < 8) {
      setError('Use a password with at least 8 characters.');
      return;
    }
    if (!minimumAgeConfirmed || !termsAccepted || !privacyAcknowledged) {
      setError('Confirm the minimum age, accept the Terms and acknowledge the Privacy Policy to continue.');
      return;
    }

    setBusy(true);
    setError('');
    setNotice('');
    try {
      const result = await signUp({
        email: cleanEmail,
        password,
        options: {
          data: {
            display_name: cleanName,
            username: cleanUsername,
            minimum_age_confirmed: true,
            minimum_age_policy_version: PRIVACY_POLICY_VERSION,
            terms_accepted: true,
            terms_version: TERMS_OF_SERVICE_VERSION,
            privacy_notice_acknowledged: true,
            privacy_version: PRIVACY_POLICY_VERSION,
            analytics_enabled: analyticsEnabled,
            personalization_enabled: personalizationEnabled,
            marketing_enabled: marketingEnabled,
          },
          emailRedirectTo: Linking.createURL('callback'),
        },
      });

      if (result.needsEmailConfirmation) {
        setNotice('Check your email for the confirmation link. Open it on this device, then return to LOOP.');
      } else {
        router.replace('/');
      }
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : 'Account creation failed. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const checkboxStyle = (checked: boolean) => [
    s.checkbox,
    checked && s.checkboxChecked,
  ];

  return (
    <KeyboardAvoidingView style={s.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <StatusBar style={palette === Colors.dark ? "light" : "dark"} />
      <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
        <View style={s.mark}><Text style={s.markText}>L</Text></View>
        <Text style={s.brand}>loop.</Text>
        <Text style={s.heading}>Create your account</Text>
        <Text style={s.copy}>Create a LOOP account to connect with people and communities worldwide. You do not need to be a student or belong to an institution.</Text>

        <Text style={s.label}>Full name</Text>
        <TextInput value={name} onChangeText={setName} style={s.input} placeholder="Your name" placeholderTextColor="#89919D" autoCapitalize="words" maxLength={60} />

        <Text style={s.label}>Username</Text>
        <TextInput value={username} onChangeText={value => setUsername(value.toLowerCase().replace(/[^a-z0-9_]/g, ''))} style={s.input} placeholder="Choose a username" placeholderTextColor="#89919D" autoCapitalize="none" maxLength={24} />
        <Text style={s.hint}>3–24 characters. Letters, numbers and underscores.</Text>

        <Text style={s.label}>Email address</Text>
        <TextInput value={email} onChangeText={setEmail} style={s.input} placeholder="you@example.com" placeholderTextColor="#89919D" autoCapitalize="none" keyboardType="email-address" autoComplete="email" />

        <Text style={s.label}>Password</Text>
        <TextInput value={password} onChangeText={setPassword} style={s.input} placeholder="At least 8 characters" placeholderTextColor="#89919D" secureTextEntry autoComplete="new-password" />

        <View style={s.legalSection}>
          <Text style={s.sectionHeading}>Before you continue</Text>
          <Text style={s.draftNotice}>The linked Terms and Privacy Policy are working drafts and are not approved for public launch. Final legal review and publication are still required.</Text>

          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/terms-of-service')}
            style={s.documentLink}
          >
            <Text style={s.documentLinkText}>Read Terms of Service (draft)</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/privacy-policy')}
            style={s.documentLink}
          >
            <Text style={s.documentLinkText}>Read Privacy Policy (draft)</Text>
          </Pressable>

          <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: minimumAgeConfirmed }} onPress={() => setMinimumAgeConfirmed(value => !value)} style={s.checkRow}>
            <View style={checkboxStyle(minimumAgeConfirmed)}>{minimumAgeConfirmed ? <Text style={s.checkMark}>✓</Text> : null}</View>
            <Text style={s.checkText}>I confirm that I am at least 16 years old. This is an age declaration; additional age-assurance safeguards remain a pre-launch requirement.</Text>
          </Pressable>
          <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: termsAccepted }} onPress={() => setTermsAccepted(value => !value)} style={s.checkRow}>
            <View style={checkboxStyle(termsAccepted)}>{termsAccepted ? <Text style={s.checkMark}>✓</Text> : null}</View>
            <Text style={s.checkText}>I agree to the Terms of Service.</Text>
          </Pressable>
          <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: privacyAcknowledged }} onPress={() => setPrivacyAcknowledged(value => !value)} style={s.checkRow}>
            <View style={checkboxStyle(privacyAcknowledged)}>{privacyAcknowledged ? <Text style={s.checkMark}>✓</Text> : null}</View>
            <Text style={s.checkText}>I acknowledge that I have read the Privacy Policy.</Text>
          </Pressable>

          <Text style={s.optionalHeading}>Optional choices — off by default</Text>
          <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: analyticsEnabled }} onPress={() => setAnalyticsEnabled(value => !value)} style={s.checkRow}>
            <View style={checkboxStyle(analyticsEnabled)}>{analyticsEnabled ? <Text style={s.checkMark}>✓</Text> : null}</View>
            <Text style={s.checkText}>Allow optional product analytics to help improve LOOP.</Text>
          </Pressable>
          <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: personalizationEnabled }} onPress={() => setPersonalizationEnabled(value => !value)} style={s.checkRow}>
            <View style={checkboxStyle(personalizationEnabled)}>{personalizationEnabled ? <Text style={s.checkMark}>✓</Text> : null}</View>
            <Text style={s.checkText}>Allow my activity to be used for personalised recommendations when that feature is available.</Text>
          </Pressable>
          <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: marketingEnabled }} onPress={() => setMarketingEnabled(value => !value)} style={s.checkRow}>
            <View style={checkboxStyle(marketingEnabled)}>{marketingEnabled ? <Text style={s.checkMark}>✓</Text> : null}</View>
            <Text style={s.checkText}>Receive optional product updates and offers.</Text>
          </Pressable>
        </View>

        {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
        {!!notice && <Text accessibilityRole="alert" style={s.notice}>{notice}</Text>}

        <Pressable onPress={submit} disabled={busy} style={[s.button, busy && s.disabled]}>
          {busy ? <ActivityIndicator color="#fff" /> : <Text style={s.buttonText}>Create account</Text>}
        </Pressable>

        <View style={s.footer}>
          <Text style={s.muted}>Already registered? </Text>
          <Link href="/(auth)/sign-in" style={s.link}>Sign in</Link>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function createStyles(palette: Palette) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: palette.background },
    content: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 26, paddingVertical: 34 },
    mark: { width: 42, height: 42, borderRadius: 12, backgroundColor: palette.primary, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
    markText: { color: '#fff', fontSize: 25, fontWeight: '900' },
    brand: { color: palette.text, fontSize: 21, fontWeight: '900' },
    heading: { color: palette.text, fontSize: 27, fontWeight: '800', marginTop: 30 },
    copy: { color: palette.textSecondary, fontSize: 13, lineHeight: 20, marginTop: 7, marginBottom: 18 },
    label: { color: palette.text, fontSize: 13, fontWeight: '700', marginBottom: 7, marginTop: 13 },
    input: { minHeight: 50, borderWidth: 1, borderColor: palette.border, borderRadius: 10, backgroundColor: palette.backgroundElement, paddingHorizontal: 14, color: palette.text, fontSize: 14 },
    hint: { color: palette.textSecondary, fontSize: 11, marginTop: 6 },
    legalSection: { marginTop: 24, paddingTop: 18, borderTopWidth: 1, borderColor: palette.border },
    sectionHeading: { color: palette.text, fontSize: 16, fontWeight: '800' },
    draftNotice: { color: palette.warning, backgroundColor: palette.skyTint, borderRadius: 9, padding: 11, fontSize: 11, lineHeight: 17, marginTop: 10 },
    documentLink: { minHeight: 42, justifyContent: 'center', borderBottomWidth: 1, borderColor: palette.border },
    documentLinkText: { color: palette.primary, fontSize: 12, fontWeight: '800' },
    checkRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 10 },
    checkbox: { width: 20, height: 20, borderWidth: 1.5, borderColor: palette.textSecondary, borderRadius: 5, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
    checkboxChecked: { backgroundColor: palette.primary, borderColor: palette.primary },
    checkMark: { color: '#fff', fontSize: 13, fontWeight: '900', lineHeight: 16 },
    checkText: { flex: 1, color: palette.text, fontSize: 12, lineHeight: 18 },
    optionalHeading: { color: palette.text, fontSize: 12, fontWeight: '800', marginTop: 15, marginBottom: 2 },
    error: { color: palette.danger, fontSize: 13, lineHeight: 19, marginTop: 13 },
    notice: { color: palette.success, backgroundColor: palette.surfaceAlt, borderRadius: 9, padding: 12, fontSize: 13, lineHeight: 19, marginTop: 13 },
    button: { height: 52, backgroundColor: palette.primary, borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginTop: 23 },
    disabled: { opacity: .65 },
    buttonText: { color: '#fff', fontSize: 15, fontWeight: '800' },
    footer: { flexDirection: 'row', justifyContent: 'center', marginTop: 24 },
    muted: { color: palette.textSecondary, fontSize: 13 },
    link: { color: palette.primary, fontSize: 13, fontWeight: '800' },
  });
}
