// Screen 2 — Onboarding: explain the features.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, Icon } from '@/components/ui';
import { colors, space } from '@/theme';
import { ONBOARDED_KEY } from '@/lib/keys';

const PAGES = [
  { icon: 'compass-outline', title: 'Discover destinations', body: 'Search any city for live weather, holidays, Wikipedia highlights and nearby attractions from OpenStreetMap.' },
  { icon: 'calendar-outline', title: 'Plan in seconds', body: 'Pick your interests and TripSmart builds a day-by-day itinerary, grouping nearby places and moving indoor visits to rainy days.' },
  { icon: 'wallet-outline', title: 'Track every expense', body: 'Log costs in any currency. We convert them to your trip currency and warn you before you overspend.' },
  { icon: 'notifications-outline', title: 'Travel together', body: 'Invite companions, share the plan and get alerts for upcoming trips, rain and budget limits.' },
];

export default function Onboarding() {
  const [page, setPage] = useState(0);
  const p = PAGES[page];
  const last = page === PAGES.length - 1;

  async function finish() {
    await AsyncStorage.setItem(ONBOARDED_KEY, '1');
    router.replace('/register');
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg, padding: space.xl, justifyContent: 'space-between' }}>
      <View style={{ alignItems: 'flex-end' }}>
        <Text onPress={finish} style={{ color: colors.primary, fontWeight: '600', padding: space.sm }}>Skip</Text>
      </View>
      <View style={{ alignItems: 'center' }}>
        <View style={{ width: 120, height: 120, borderRadius: 60, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={p.icon} size={56} color={colors.primary} />
        </View>
        <Text style={{ fontSize: 26, fontWeight: '800', color: colors.text, marginTop: space.xl, textAlign: 'center' }}>{p.title}</Text>
        <Text style={{ fontSize: 16, color: colors.muted, marginTop: space.md, textAlign: 'center', lineHeight: 23 }}>{p.body}</Text>
      </View>
      <View>
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 8, marginBottom: space.xl }}>
          {PAGES.map((_, i) => (
            <View key={i} style={{ width: i === page ? 24 : 8, height: 8, borderRadius: 4, backgroundColor: i === page ? colors.primary : colors.border }} />
          ))}
        </View>
        <Button title={last ? 'Create an account' : 'Next'} onPress={() => (last ? finish() : setPage(page + 1))} />
        <Button
          title="I already have an account"
          variant="ghost"
          onPress={async () => {
            await AsyncStorage.setItem(ONBOARDED_KEY, '1');
            router.replace('/login');
          }}
          style={{ marginTop: space.sm }}
        />
      </View>
    </SafeAreaView>
  );
}
