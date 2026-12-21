import '../src/polyfills';
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold } from '@expo-google-fonts/inter';
import {
  Newsreader_400Regular,
  Newsreader_400Regular_Italic,
  Newsreader_500Medium,
  Newsreader_600SemiBold,
} from '@expo-google-fonts/newsreader';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useAppTheme } from '../src/components/ui';
import { CurioProvider, useCurio } from '../src/curio';

void SplashScreen.preventAutoHideAsync().catch(() => {});

function Navigator() {
  const t = useAppTheme();
  const { store } = useCurio();
  useEffect(() => {
    if (store) void SplashScreen.hideAsync().catch(() => {});
  }, [store]);
  return (
    <>
      <StatusBar style={t.dark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{ headerShown: false, contentStyle: { backgroundColor: t.background } }}
      >
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="read/[slug]" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="welcome" options={{ presentation: 'modal' }} />
        <Stack.Screen name="auth" options={{ presentation: 'modal' }} />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    Newsreader_400Regular,
    Newsreader_400Regular_Italic,
    Newsreader_500Medium,
    Newsreader_600SemiBold,
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
  });
  if (!fontsLoaded) return null;
  return (
    <SafeAreaProvider>
      <CurioProvider>
        <Navigator />
      </CurioProvider>
    </SafeAreaProvider>
  );
}
