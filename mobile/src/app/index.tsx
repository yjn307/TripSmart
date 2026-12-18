// Screen 1 — Splash: initialise Parse + restore the session, then route.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { Icon } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { colors } from '@/theme';

import { ONBOARDED_KEY } from '@/lib/keys';

export default function Splash() {
  const { ready, user } = useAuth();

  useEffect(() => {
    if (!ready) return;
    (async () => {
      if (user) return router.replace('/home');
      const seen = await AsyncStorage.getItem(ONBOARDED_KEY);
      router.replace(seen ? '/login' : '/onboarding');
    })();
  }, [ready, user]);

  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary }}>
      <Icon name="airplane" size={64} color="#fff" />
      <Text style={{ color: '#fff', fontSize: 32, fontWeight: '800', marginTop: 12 }}>TripSmart</Text>
      <Text style={{ color: '#DCE8FF', marginTop: 4 }}>Smart travel planner & trip companion</Text>
      <ActivityIndicator color="#fff" style={{ marginTop: 32 }} />
    </View>
  );
}
