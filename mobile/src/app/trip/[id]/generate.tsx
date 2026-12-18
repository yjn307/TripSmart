// Screen 18 — Generate itinerary: submit planning preferences to the generateItinerary Cloud Function.
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Text } from 'react-native';
import { INTERESTS } from '@/components/TripForm';
import { Button, Card, Chip, Chips, Icon, InlineError, P, Row, Screen, StateView } from '@/components/ui';
import { useAsync } from '@/hooks/useAsync';
import { api } from '@/lib/api';
import { titleCase } from '@/lib/format';
import { colors, space } from '@/theme';

export default function GenerateItinerary() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useAsync(() => api.getTrip(id), [id], { onFocus: false });
  const [interests, setInterests] = useState<string[]>([]);
  const [limit, setLimit] = useState(4);
  const [startHour, setStartHour] = useState(9);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (t.data) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- hydrate the form once the server data arrives
      setInterests(t.data.trip.interests.length ? t.data.trip.interests : ['culture']);
      setLimit(t.data.trip.dailyActivityLimit || 4);
    }
  }, [t.data]);

  async function generate() {
    if (!interests.length) return setError('Pick at least one interest.');
    const run = async () => {
      setBusy(true);
      setError(null);
      try {
        const r = await api.generateItinerary({ tripId: id, interests, dailyLimit: limit, startHour });
        Alert.alert(
          'Itinerary ready',
          `${r.stats.activities} activities over ${r.stats.days} days.` +
            (r.stats.rainyDays ? ` ${r.stats.rainyDays} rainy day(s) got indoor picks.` : '') +
            (r.stats.daysWithoutForecast ? ` ${r.stats.daysWithoutForecast} day(s) are beyond the forecast.` : '')
        );
        router.replace(`/trip/${id}/itinerary`);
      } catch (e: any) {
        setError(e.message);
      } finally {
        setBusy(false);
      }
    };
    if (t.data?.trip.itineraryGeneratedAt) {
      Alert.alert('Replace current itinerary?', 'Manual edits will be lost.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Replace', style: 'destructive', onPress: run },
      ]);
    } else run();
  }

  return (
    <Screen title="Generate itinerary">
      <StateView loading={t.loading} error={t.error} onRetry={t.reload}>
        <Card style={{ backgroundColor: colors.primarySoft, borderColor: colors.primarySoft }}>
          <Row style={{ alignItems: 'flex-start' }}>
            <Icon name="sparkles-outline" color={colors.primary} />
            <P style={{ flex: 1 }}>
              We rank real attractions near {t.data?.trip.destination.name} by your interests, group nearby places into the same day and
              move indoor visits to days with rain in the forecast.
            </P>
          </Row>
        </Card>
        {error && <InlineError message={error} />}
        <Text style={{ fontWeight: '600', color: colors.text, marginBottom: 6 }}>Interests</Text>
        <Chips>
          {INTERESTS.map((i) => (
            <Chip key={i} label={titleCase(i)} selected={interests.includes(i)} onPress={() => setInterests((c) => (c.includes(i) ? c.filter((x) => x !== i) : [...c, i]))} />
          ))}
        </Chips>
        <Text style={{ fontWeight: '600', color: colors.text, marginBottom: 6 }}>Activities per day</Text>
        <Chips>
          {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => <Chip key={n} label={String(n)} selected={limit === n} onPress={() => setLimit(n)} />)}
        </Chips>
        <Text style={{ fontWeight: '600', color: colors.text, marginBottom: 6 }}>Start each day at</Text>
        <Chips>
          {[7, 8, 9, 10, 11].map((h) => <Chip key={h} label={`${h}:00`} selected={startHour === h} onPress={() => setStartHour(h)} />)}
        </Chips>
        <Button title={busy ? 'Planning your trip…' : 'Generate'} icon="sparkles" onPress={generate} loading={busy} style={{ marginTop: space.md }} />
        {busy && <P muted style={{ textAlign: 'center', marginTop: space.sm }}>Fetching attractions and weather — this can take up to 30 seconds the first time.</P>}
      </StateView>
    </Screen>
  );
}
