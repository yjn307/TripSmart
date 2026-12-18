// Screen 13 — My trips: upcoming and past trips, plus pending invitations.
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, View } from 'react-native';
import { TripCard } from '@/components/travel';
import { Badge, Button, Card, Chip, Chips, H2, P, Row, Screen, StateView } from '@/components/ui';
import { useAsync } from '@/hooks/useAsync';
import { api } from '@/lib/api';
import { dateRange } from '@/lib/format';
import { space } from '@/theme';

export default function MyTrips() {
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<'upcoming' | 'past' | 'invitations'>((params.tab as any) || 'upcoming');
  const trips = useAsync(() => api.listMyTrips(), []);
  const invites = useAsync(() => api.listMyInvitations(), []);
  const [busy, setBusy] = useState<string | null>(null);

  async function respond(id: string, accept: boolean) {
    setBusy(id);
    try {
      const r = await api.respondToInvitation(id, accept);
      await Promise.all([invites.reload(), trips.reload()]);
      if (accept) router.push(`/trip/${r.tripId}`);
    } catch (e: any) {
      Alert.alert('Could not respond', e.message);
    } finally {
      setBusy(null);
    }
  }

  const list = tab === 'upcoming' ? trips.data?.upcoming : trips.data?.past;
  const inviteCount = invites.data?.invitations.length || 0;

  return (
    <Screen edges={[]} onRefresh={() => { trips.refresh(); invites.refresh(); }} refreshing={trips.refreshing}>
      <Chips>
        <Chip label="Upcoming" selected={tab === 'upcoming'} onPress={() => setTab('upcoming')} />
        <Chip label="Past" selected={tab === 'past'} onPress={() => setTab('past')} />
        <Chip label={`Invitations${inviteCount ? ` (${inviteCount})` : ''}`} selected={tab === 'invitations'} onPress={() => setTab('invitations')} />
      </Chips>

      {tab === 'invitations' ? (
        <StateView loading={invites.loading} error={invites.error} onRetry={invites.reload} empty={!inviteCount} emptyText="No pending invitations." emptyIcon="mail-open-outline">
          {invites.data?.invitations.map((i) => (
            <Card key={i.id}>
              <Row style={{ justifyContent: 'space-between' }}>
                <H2 style={{ marginTop: 0 }}>{i.tripTitle}</H2>
                <Badge label={i.role} />
              </Row>
              <P muted>{i.destination.name} · {dateRange(i.startDate, i.endDate)}</P>
              {i.invitedBy && <P muted>Invited by {i.invitedBy}</P>}
              <Row style={{ marginTop: space.md }}>
                <Button title="Accept" small onPress={() => respond(i.id, true)} loading={busy === i.id} style={{ flex: 1 }} />
                <Button title="Decline" small variant="secondary" onPress={() => respond(i.id, false)} disabled={busy === i.id} style={{ flex: 1 }} />
              </Row>
            </Card>
          ))}
        </StateView>
      ) : (
        <StateView
          loading={trips.loading}
          error={trips.error}
          onRetry={trips.reload}
          empty={!list?.length}
          emptyText={tab === 'upcoming' ? 'No upcoming trips yet.' : 'No past trips.'}
          emptyIcon="airplane-outline">
          {list?.map((t) => <TripCard key={t.id} trip={t} />)}
        </StateView>
      )}
      {tab === 'upcoming' && (
        <View style={{ marginTop: space.md }}>
          <Button title="Plan a new trip" icon="add" onPress={() => router.push('/trip/create')} />
        </View>
      )}
    </Screen>
  );
}
