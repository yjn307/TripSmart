// Screen 9 — Destination details: Wikipedia summary, weather, holidays, links to attractions.
import { Image } from 'expo-image';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';
import { WeatherStrip } from '@/components/travel';
import { Button, Card, DataStamp, H1, H2, Icon, InlineError, ListItem, P, Row, Screen, StateView } from '@/components/ui';
import { useAsync } from '@/hooks/useAsync';
import { api } from '@/lib/api';
import { niceDate, weatherIcon } from '@/lib/format';
import type { Place } from '@/lib/types';
import { colors, space } from '@/theme';

export default function DestinationDetails() {
  const params = useLocalSearchParams<{ id?: string; place?: string }>();
  const place: Place | undefined = params.place ? JSON.parse(params.place) : undefined;
  const d = useAsync(() => api.getDestinationDetails(params.id ? { destinationId: params.id } : { place }), [params.id, params.place], { onFocus: false });
  const [fav, setFav] = useState<boolean | null>(null);
  const isFav = fav ?? d.data?.isFavorite ?? false;
  const dest = d.data?.destination;

  async function toggleFav() {
    if (!dest) return;
    setFav(!isFav);
    try {
      const r = await api.toggleFavorite('destination', dest.id);
      setFav(r.isFavorite);
    } catch {
      setFav(isFav);
    }
  }

  return (
    <Screen
      title={dest?.name || place?.name || 'Destination'}
      onRefresh={d.refresh}
      refreshing={d.refreshing}
      headerRight={() =>
        dest ? (
          <Pressable onPress={toggleFav} hitSlop={10} accessibilityLabel={isFav ? 'Remove from favorites' : 'Save to favorites'}>
            <Icon name={isFav ? 'heart' : 'heart-outline'} color={isFav ? colors.danger : colors.text} size={24} />
          </Pressable>
        ) : null
      }>
      <Stack.Screen options={{}} />
      <StateView loading={d.loading} error={d.error} onRetry={d.reload}>
        {dest && (
          <>
            {dest.image && <Image source={{ uri: dest.image }} style={{ width: '100%', height: 200, borderRadius: 12, marginBottom: space.md }} contentFit="cover" />}
            <H1>{dest.name}</H1>
            <P muted>{[dest.region, dest.country].filter(Boolean).join(', ')}</P>

            <Row style={{ marginVertical: space.md }}>
              <Button title="Plan a trip" icon="add" style={{ flex: 1 }} onPress={() => router.push({ pathname: '/trip/create', params: { destinationId: dest.id, destinationName: dest.name } })} />
              <Button title="Attractions" icon="star-outline" variant="secondary" style={{ flex: 1 }} onPress={() => router.push({ pathname: '/destination/attractions', params: { destinationId: dest.id, name: dest.name } })} />
            </Row>

            <H2>About</H2>
            {d.data?.wiki ? (
              <Card>
                <P>{d.data.wiki.extract}</P>
                <Text onPress={() => Linking.openURL(d.data!.wiki!.url)} style={{ color: colors.primary, marginTop: space.sm }}>Read more on Wikipedia</Text>
                <DataStamp source={d.data.wiki.attribution} fetchedAt={d.data.wiki.fetchedAt} />
              </Card>
            ) : (
              <InlineError message={d.data?.wikiError || 'No Wikipedia article found for this place.'} onRetry={d.reload} />
            )}

            <H2>Weather</H2>
            {d.data?.weather ? (
              <>
                {d.data.weather.current && (
                  <Card>
                    <Row>
                      <Icon name={weatherIcon(d.data.weather.current.code)} size={36} color={colors.primary} />
                      <View>
                        <Text style={{ fontSize: 24, fontWeight: '700', color: colors.text }}>{Math.round(d.data.weather.current.temperature)}°C</Text>
                        <P muted>{d.data.weather.current.summary} · wind {Math.round(d.data.weather.current.wind)} km/h</P>
                      </View>
                    </Row>
                  </Card>
                )}
                <WeatherStrip days={d.data.weather.days} />
                <Row style={{ justifyContent: 'space-between' }}>
                  <DataStamp source="Open-Meteo.com" fetchedAt={d.data.weather.fetchedAt} stale={d.data.weather.stale} />
                  <Text onPress={() => router.push({ pathname: '/weather', params: { lat: String(dest.latitude), lon: String(dest.longitude), name: dest.name } })} style={{ color: colors.primary, marginTop: space.sm }}>16-day forecast</Text>
                </Row>
              </>
            ) : (
              <InlineError message={d.data?.weatherError || 'Weather unavailable.'} onRetry={d.reload} />
            )}

            <H2>Upcoming public holidays</H2>
            {d.data?.holidays ? (
              d.data.holidays.upcoming.length ? (
                <Card style={{ paddingVertical: space.sm }}>
                  {d.data.holidays.upcoming.map((h) => (
                    <ListItem key={h.date + h.name} icon="calendar-outline" title={h.name} subtitle={niceDate(h.date, true)} />
                  ))}
                  <DataStamp source="Nager.Date" fetchedAt={d.data.holidays.fetchedAt} />
                </Card>
              ) : (
                <P muted>No more public holidays this year.</P>
              )
            ) : (
              <InlineError message={d.data?.holidaysError || 'Holiday data unavailable for this country.'} />
            )}
          </>
        )}
      </StateView>
    </Screen>
  );
}
