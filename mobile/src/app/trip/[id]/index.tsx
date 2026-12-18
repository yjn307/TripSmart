// Screen 15 — Trip details: overview with stats and links to every trip tool.
import { router, useLocalSearchParams } from 'expo-router';
import { Alert, View } from 'react-native';
import { Stat } from '@/components/travel';
import { Badge, Button, Card, H1, H2, InlineError, ListItem, P, ProgressBar, Row, Screen, StateView } from '@/components/ui';
import { useAsync } from '@/hooks/useAsync';
import { api } from '@/lib/api';
import { dateRange, money, niceDate } from '@/lib/format';
import { space } from '@/theme';

export default function TripDetails() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const s = useAsync(() => api.getTripSummary(id), [id]);
  const weather = useAsync(() => api.checkWeather(id), [id], { onFocus: false });
  const t = s.data?.trip;
  const isOwner = t?.role === 'owner';
  const canEdit = t?.role === 'owner' || t?.role === 'editor';

  function confirmDelete() {
    Alert.alert('Delete trip?', 'This removes the itinerary, expenses, packing list and companions. It cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await api.deleteTrip(id);
            router.replace('/trips');
          } catch (e: any) {
            Alert.alert('Could not delete', e.message);
          }
        },
      },
    ]);
  }

  const go = (path: string) => router.push(`/trip/${id}/${path}` as never);

  return (
    <Screen title={t?.title || 'Trip'} onRefresh={s.refresh} refreshing={s.refreshing}>
      <StateView loading={s.loading} error={s.error} onRetry={s.reload}>
        {t && s.data && (
          <>
            <Row style={{ justifyContent: 'space-between' }}>
              <H1>{t.title}</H1>
              {t.role && <Badge label={t.role} />}
            </Row>
            <P muted>{t.destination.name}{t.destination.country ? `, ${t.destination.country}` : ''}</P>
            <P muted>{dateRange(t.startDate, t.endDate)}</P>
            {s.data.daysUntilStart > 0 && <P style={{ marginTop: space.sm, fontWeight: '600' }}>Starts in {s.data.daysUntilStart} day{s.data.daysUntilStart === 1 ? '' : 's'}</P>}

            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: space.md }}>
              <Stat icon="calendar-outline" label="Days" value={String(s.data.lengthDays)} />
              <Stat icon="list-outline" label="Activities" value={String(s.data.activityCount)} />
              <Stat icon="people-outline" label="Travellers" value={String(s.data.travellers)} />
              <Stat icon="checkbox-outline" label="Packed" value={`${s.data.packing.completed}/${s.data.packing.total}`} />
            </View>

            {t.budget > 0 && (
              <Card style={{ marginTop: space.md }} onPress={() => go('budget')}>
                <P style={{ fontWeight: '600', marginBottom: space.sm }}>Budget · {s.data.budget.percent}% used</P>
                <ProgressBar percent={s.data.budget.percent} />
                <P muted style={{ marginTop: 4 }}>{money(t.spent, t.currency)} of {money(t.budget, t.currency)}</P>
              </Card>
            )}

            {weather.data && weather.data.adverseDays.length > 0 && (
              <InlineError message={`Rain expected on ${weather.data.adverseDays.map((d) => niceDate(d.date)).join(', ')} — indoor activities are favoured on those days.`} />
            )}
            {s.data.holidays && s.data.holidays.length > 0 && (
              <Card>
                <P style={{ fontWeight: '600' }}>Public holidays during your trip</P>
                {s.data.holidays.map((h) => <P key={h.date} muted>{niceDate(h.date)} — {h.name} (some places may close)</P>)}
              </Card>
            )}

            <H2>Plan</H2>
            <Card style={{ paddingVertical: space.sm }}>
              <ListItem icon="calendar-outline" title="Itinerary" subtitle={t.itineraryGeneratedAt ? `${s.data.itineraryDays} days planned` : 'Not generated yet'} onPress={() => go('itinerary')} />
              <ListItem icon="map-outline" title="Map" subtitle="All stops by day" onPress={() => go('map')} />
              <ListItem icon="partly-sunny-outline" title="Weather" subtitle="Destination forecast" onPress={() => router.push({ pathname: '/weather', params: { lat: String(t.destination.latitude), lon: String(t.destination.longitude), name: t.destination.name, start: t.startDate, end: t.endDate } })} />
              <ListItem icon="star-outline" title="Attractions" onPress={() => router.push({ pathname: '/destination/attractions', params: { destinationId: t.destination.id, name: t.destination.name } })} />
            </Card>
            <H2>Money & packing</H2>
            <Card style={{ paddingVertical: space.sm }}>
              <ListItem icon="wallet-outline" title="Budget dashboard" onPress={() => go('budget')} />
              <ListItem icon="receipt-outline" title="Expense history" onPress={() => go('expenses')} />
              {canEdit && <ListItem icon="add-circle-outline" title="Add expense" onPress={() => go('add-expense')} />}
              <ListItem icon="bag-check-outline" title="Packing checklist" onPress={() => go('packing')} />
            </Card>
            <H2>People</H2>
            <Card style={{ paddingVertical: space.sm }}>
              <ListItem icon="people-outline" title="Travel companions" subtitle={isOwner ? 'Invite and manage members' : 'Who’s coming'} onPress={() => go('companions')} />
            </Card>
            {t.notes ? (
              <Card><P muted>Notes</P><P>{t.notes}</P></Card>
            ) : null}
            {isOwner && (
              <Row style={{ marginTop: space.md }}>
                <Button title="Edit trip" icon="create-outline" variant="secondary" onPress={() => go('edit')} style={{ flex: 1 }} />
                <Button title="Delete" icon="trash-outline" variant="danger" onPress={confirmDelete} style={{ flex: 1 }} />
              </Row>
            )}
          </>
        )}
      </StateView>
    </Screen>
  );
}
