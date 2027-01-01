import { Stack } from 'expo-router';
import { ActivityIndicator, StyleSheet, View, useColorScheme } from 'react-native';
import { AuthProvider, useAuth } from '../../lib/auth';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Colors } from '@/constants/theme';
import { AppearanceProvider } from '@/contexts/appearance-context';

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <RootNavigator />
      </AuthProvider>
    </SafeAreaProvider>
  );
}

function RootNavigator() {
  const { session, loading } = useAuth();
  const palette = useColorScheme() === 'dark' ? Colors.dark : Colors.light;

  if (loading) {
    return (
      <View style={[styles.loading, { backgroundColor: palette.background }]}>
        <ActivityIndicator color={palette.primary} />
      </View>
    );
  }

  return (
    <AppearanceProvider userId={session?.user.id ?? null}>
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={!!session} redirectTo={{ name: '(auth)' }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="moderation" />
        <Stack.Screen name="ai-operations" />
      </Stack.Protected>
      <Stack.Protected guard={!session} redirectTo={{ name: 'index' }}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>
      <Stack.Screen name="update-password" />
      <Stack.Screen name="callback" />
      <Stack.Screen name="privacy-policy" />
      <Stack.Screen name="terms-of-service" />
    </Stack>
    </AppearanceProvider>
  );
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
