// Screen 6 — Home: upcoming trips and recommendations.
import { router } from 'expo-router';
import { Text, View } from 'react-native';
import { TripCard } from '@/components/travel';
import { Button, Card, DataStamp, H2, Icon, InlineError, ListItem, P, Row, Screen, StateView } from '@/components/ui';
import { useAsync } from '@/hooks/useAsync';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { CATEGORY_ICON, titleCase } from '@/lib/format';
import { colors, space } from '@/theme';

export default function Home() {
  const { user } = useAuth();
  const trips = useAsync(() => api.listMyTrips(), []);
  const config = useAsync(() => api.getPublicConfig(), [], { onFocus: false });
  const next = trips.data?.upcoming[0];
  const recs = useAsync(
    () => (next ? api.recommendAttractions(next.destination.id, 5) : Promise.resolve(null)),
    [next?.destination.id],
    { onFocus: false }
  );

  return (
    <Screen onRefresh={() => { trips.refresh(); recs.reload(); }} refreshing={trips.refreshing} edges={[]}>
      {!!config.data?.maintenanceMessage && (
        <Card style={{ backgroundColor: colors.warnSoft, borderColor: colors.warnSoft }}>
          <Row><Icon name="megaphone-outline" color="#92400E" /><P style={{ flex: 1 }}>{config.data.maintenanceMessage}</P></Row>
        </Card>
      )}
      <Text style={{ fontSize: 24, fontWeight: '800', color: colors.text }}>Hi{user?.displayName ? `, ${user.displayName}` : ''} 👋</Text>
      <P muted style={{ marginBottom: space.md }}>Where to next?</P>

      <Row style={{ marginBottom: space.md }}>
        <Button title="Plan a trip" icon="add" onPress={() => router.push('/trip/create')} style={{ flex: 1 }} />
        <Button title="Search" icon="search" variant="secondary" onPress={() => router.push('/destination/search')} style={{ flex: 1 }} />
      </Row>

      <H2>Upcoming trips</H2>
      <StateView loading={trips.loading} error={trips.error} onRetry={trips.reload} empty={!trips.data?.upcoming.length} emptyText="No upcoming trips. Tap “Plan a trip” to start." emptyIcon="airplane-outline">
        {trips.data?.upcoming.slice(0, 3).map((t) => <TripCard key={t.id} trip={t} />)}
        {(trips.data?.upcoming.length ?? 0) > 3 && <Button title="See all trips" variant="ghost" onPress={() => router.push('/trips')} />}
      </StateView>

      {next && (
        <>
          <H2>Recommended in {next.destination.name}</H2>
          {recs.error ? (
            <InlineError message={recs.error} onRetry={recs.reload} />
          ) : (
            <StateView loading={recs.loading} error={null} empty={!recs.data?.recommendations.length} emptyText="No recommendations yet.">
              <Card style={{ paddingVertical: space.sm }}>
                {recs.data?.recommendations.map((a) => (
                  <ListItem key={a.id} title={a.name} subtitle={titleCase(a.category)} icon={CATEGORY_ICON[a.category] || 'star-outline'} image={a.image} onPress={() => router.push(`/attraction/${a.id}`)} />
                ))}
              </Card>
              <DataStamp source="Ranked by your interests · © OpenStreetMap contributors" fetchedAt={recs.data?.fetchedAt} />
            </StateView>
          )}
        </>
      )}

      <H2>Tools</H2>
      <View style={{ flexDirection: 'row', gap: space.sm }}>
        <Card style={{ flex: 1, alignItems: 'center' }} onPress={() => router.push('/currency')}>
          <Icon name="swap-horizontal" color={colors.primary} size={26} />
          <P style={{ marginTop: 4 }}>Currency</P>
        </Card>
        <Card style={{ flex: 1, alignItems: 'center' }} onPress={() => router.push('/favorites')}>
          <Icon name="heart" color={colors.danger} size={26} />
          <P style={{ marginTop: 4 }}>Favorites</P>
        </Card>
        <Card style={{ flex: 1, alignItems: 'center' }} onPress={() => router.push('/explore')}>
          <Icon name="compass" color={colors.accent} size={26} />
          <P style={{ marginTop: 4 }}>Explore</P>
        </Card>
      </View>
    </Screen>
  );
}
