import { Stack } from 'expo-router';
import { useFonts } from 'expo-font';
import { Inter_300Light } from '@expo-google-fonts/inter/300Light';
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { Inter_900Black } from '@expo-google-fonts/inter/900Black';
import { Poppins_400Regular } from '@expo-google-fonts/poppins/400Regular';
import { Montserrat_400Regular } from '@expo-google-fonts/montserrat/400Regular';
import { Raleway_400Regular } from '@expo-google-fonts/raleway/400Regular';
import { Oswald_400Regular } from '@expo-google-fonts/oswald/400Regular';
import { Oswald_700Bold } from '@expo-google-fonts/oswald/700Bold';
import { PlayfairDisplay_400Regular } from '@expo-google-fonts/playfair-display/400Regular';
import { PlayfairDisplay_700Bold } from '@expo-google-fonts/playfair-display/700Bold';
import { Lora_400Regular } from '@expo-google-fonts/lora/400Regular';
import { Merriweather_400Regular } from '@expo-google-fonts/merriweather/400Regular';
import { DancingScript_400Regular } from '@expo-google-fonts/dancing-script/400Regular';
import { Pacifico_400Regular } from '@expo-google-fonts/pacifico/400Regular';
import { SpaceMono_400Regular } from '@expo-google-fonts/space-mono/400Regular';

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
  const [fontsLoaded, fontError] = useFonts({
    Inter_300Light, Inter_400Regular, Inter_600SemiBold, Inter_900Black,
    Poppins_400Regular, Montserrat_400Regular, Raleway_400Regular,
    Oswald_400Regular, Oswald_700Bold, PlayfairDisplay_400Regular,
    PlayfairDisplay_700Bold, Lora_400Regular, Merriweather_400Regular,
    DancingScript_400Regular, Pacifico_400Regular, SpaceMono_400Regular,
  });
  const palette = useColorScheme() === 'dark' ? Colors.dark : Colors.light;

  if (loading || (!fontsLoaded && !fontError)) {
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
