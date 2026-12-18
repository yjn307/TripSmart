import * as Notifications from 'expo-notifications';
import { router, Stack, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider, useAuth } from '@/lib/auth';
import { registerForPush, urlFromResponse } from '@/lib/push';
import { colors } from '@/theme';

SplashScreen.preventAutoHideAsync().catch(() => {});

// Notification responses only exist on iOS/Android (the web preview has no push).
const useLastNotificationResponse = Platform.OS === 'web' ? () => null : Notifications.useLastNotificationResponse;

/** Redirects between the auth flow and the app, and wires notification deep links. */
function Guard() {
  const { ready, user } = useAuth();
  const segments = useSegments();
  const lastResponse = useLastNotificationResponse();

  useEffect(() => {
    if (!ready) return;
    SplashScreen.hideAsync().catch(() => {});
    const inAuth = segments[0] === '(auth)';
    const segs = segments as string[];
    const atSplash = segs.length === 0 || segs[0] === 'index';
    if (!user && !inAuth && !atSplash) router.replace('/onboarding');
    if (user && inAuth) router.replace('/home');
  }, [ready, user, segments]);

  // Register this device for remote push once signed in (no prompt if the user already declined).
  useEffect(() => {
    if (user) registerForPush({ prompt: true }).catch(() => {});
  }, [user]);

  // Cold start / background tap on a notification → open its screen.
  useEffect(() => {
    if (!user) return;
    const url = urlFromResponse(lastResponse);
    if (url) {
      router.push(url as never);
      Notifications.clearLastNotificationResponseAsync?.().catch(() => {});
    }
  }, [lastResponse, user]);

  // Taps while the app is running.
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const sub = Notifications.addNotificationResponseReceivedListener((resp) => {
      const url = urlFromResponse(resp);
      if (url) router.push(url as never);
    });
    return () => sub.remove();
  }, []);

  return null;
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <StatusBar style="dark" />
        <Guard />
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: colors.bg },
            headerShadowVisible: false,
            headerTintColor: colors.text,
            headerBackButtonDisplayMode: 'minimal',
            contentStyle: { backgroundColor: colors.bg },
          }}>
          <Stack.Screen name="index" options={{ headerShown: false }} />
          <Stack.Screen name="(auth)" options={{ headerShown: false }} />
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        </Stack>
      </AuthProvider>
    </SafeAreaProvider>
  );
}
