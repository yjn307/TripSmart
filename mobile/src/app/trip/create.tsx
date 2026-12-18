// Screen 14 — Create trip: destination, dates and preferences.
import { router, useLocalSearchParams } from 'expo-router';
import { Text } from 'react-native';
import { emptyTripForm, INTERESTS, TripForm } from '@/components/TripForm';
import { Card, Icon, P, Row, Screen, StateView } from '@/components/ui';
import { useAsync } from '@/hooks/useAsync';
import { api } from '@/lib/api';
import type { Place } from '@/lib/types';
import { colors, space } from '@/theme';

export default function CreateTrip() {
  const params = useLocalSearchParams<{ destinationId?: string; destinationName?: string; place?: string }>();
  const place: Place | null = params.place ? JSON.parse(params.place) : null;
  const destName = params.destinationName || place?.name;
  const prefs = useAsync(() => api.getPreferences(), [], { onFocus: false });

  const destinationSlot = (
    <>
      <Text style={{ fontWeight: '600', color: colors.text, marginBottom: 6 }}>Destination</Text>
      <Card onPress={() => router.push({ pathname: '/destination/search', params: { pick: 'trip' } })} style={{ paddingVertical: space.md }}>
        <Row>
          <Icon name="location-outline" color={colors.primary} />
          <P style={{ flex: 1, color: destName ? colors.text : colors.muted }}>
            {destName ? `${destName}${place?.country ? `, ${place.country}` : ''}` : 'Choose a destination'}
          </P>
          <Icon name="chevron-forward" color={colors.muted} />
        </Row>
      </Card>
    </>
  );

  return (
    <Screen title="New trip">
      <StateView loading={prefs.loading} error={null}>
        <TripForm
          key={params.place || params.destinationId || 'blank'}
          initial={{
            ...emptyTripForm(prefs.data?.homeCurrency || 'USD'),
            title: destName ? `Trip to ${destName}` : '',
            interests: (prefs.data?.interests || []).filter((i) => INTERESTS.includes(i)).length
              ? (prefs.data?.interests || []).filter((i) => INTERESTS.includes(i))
              : ['culture'],
          }}
          destinationSlot={destinationSlot}
          submitLabel="Create trip"
          onSubmit={async (v) => {
            let destinationId = params.destinationId;
            if (!destinationId && place) destinationId = (await api.getDestinationDetails({ place })).destination.id;
            if (!destinationId) throw new Error('Choose a destination first.');
            const { trip } = await api.createTrip({
              title: v.title,
              destinationId,
              startDate: v.startDate,
              endDate: v.endDate,
              currency: v.currency,
              budget: v.budget ? Number(v.budget) : 0,
              interests: v.interests,
              dailyActivityLimit: v.dailyActivityLimit,
              notes: v.notes,
            });
            router.replace(`/trip/${trip.id}`);
          }}
        />
      </StateView>
    </Screen>
  );
}
