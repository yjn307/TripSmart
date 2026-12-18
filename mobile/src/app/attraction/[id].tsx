// Screen 11 — Attraction details: location map, info, Wikipedia text, add to a trip.
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Linking, Platform, Pressable, Text } from 'react-native';
import MapView, { Marker } from 'react-native-maps';
import { Badge, Button, Card, DataStamp, H1, Icon, ListItem, P, Row, Screen, StateView } from '@/components/ui';
import { useAsync } from '@/hooks/useAsync';
import { api } from '@/lib/api';
import { titleCase } from '@/lib/format';
import { colors, space } from '@/theme';

export default function AttractionDetails() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const d = useAsync(() => api.getAttractionDetails(id), [id], { onFocus: false });
  const [fav, setFav] = useState<boolean | null>(null);
  const isFav = fav ?? d.data?.isFavorite ?? false;
  const a = d.data?.attraction;

  async function toggleFav() {
    setFav(!isFav);
    try {
      setFav((await api.toggleFavorite('attraction', id)).isFavorite);
    } catch {
      setFav(isFav);
    }
  }

  async function addToTrip() {
    try {
      const trips = await api.listMyTrips();
      const editable = trips.upcoming.filter((t) => t.destination.id === a?.destinationId && t.role !== 'viewer' && t.itineraryGeneratedAt);
      if (!editable.length) return Alert.alert('No matching trip', 'Create a trip to this destination and generate its itinerary first.');
      const trip = editable[0];
      const it = await api.getItinerary(trip.id);
      Alert.alert(`Add to “${trip.title}”`, 'Choose a day', [
        ...it.days.slice(0, 6).map((day, i) => ({
          text: `Day ${i + 1}`,
          onPress: async () => {
            try {
              await api.addActivity({ dayId: day.id, attractionId: id });
              Alert.alert('Added', `${a?.name} was added to day ${i + 1}.`);
            } catch (e: any) {
              Alert.alert('Could not add', e.message);
            }
          },
        })),
        { text: 'Cancel', style: 'cancel' as const },
      ]);
    } catch (e: any) {
      Alert.alert('Error', e.message);
    }
  }

  const openMaps = () => {
    if (!a) return;
    const url = Platform.select({
      ios: `http://maps.apple.com/?ll=${a.latitude},${a.longitude}&q=${encodeURIComponent(a.name)}`,
      default: `geo:${a.latitude},${a.longitude}?q=${a.latitude},${a.longitude}(${encodeURIComponent(a.name)})`,
    });
    Linking.openURL(url!).catch(() => Linking.openURL(`https://www.openstreetmap.org/?mlat=${a.latitude}&mlon=${a.longitude}#map=17/${a.latitude}/${a.longitude}`));
  };

  return (
    <Screen
      title={a?.name || 'Attraction'}
      headerRight={() => (a ? <Pressable onPress={toggleFav} hitSlop={10}><Icon name={isFav ? 'heart' : 'heart-outline'} color={isFav ? colors.danger : colors.text} size={24} /></Pressable> : null)}>
      <StateView loading={d.loading} error={d.error} onRetry={d.reload}>
        {a && (
          <>
            {(d.data?.wiki?.image || a.image) && <Image source={{ uri: (d.data?.wiki?.image || a.image)! }} style={{ width: '100%', height: 200, borderRadius: 12, marginBottom: space.md }} contentFit="cover" />}
            <H1>{a.name}</H1>
            <Row style={{ marginBottom: space.md }}>
              <Badge label={titleCase(a.category)} />
              {a.indoor && <Badge label="Indoor" tone="success" />}
            </Row>
            <MapView
              style={{ height: 180, borderRadius: 12, marginBottom: space.sm }}
              initialRegion={{ latitude: a.latitude, longitude: a.longitude, latitudeDelta: 0.01, longitudeDelta: 0.01 }}
              scrollEnabled={false}>
              <Marker coordinate={{ latitude: a.latitude, longitude: a.longitude }} title={a.name} />
            </MapView>
            <Card style={{ paddingVertical: space.sm }}>
              <ListItem icon="navigate-outline" title="Open in maps" subtitle={`${a.latitude.toFixed(5)}, ${a.longitude.toFixed(5)}`} onPress={openMaps} />
              {a.openingHours && <ListItem icon="time-outline" title="Opening hours" subtitle={a.openingHours} />}
              {a.website && <ListItem icon="globe-outline" title="Website" subtitle={a.website} onPress={() => Linking.openURL(a.website!)} />}
            </Card>
            {d.data?.wiki ? (
              <Card>
                <P>{d.data.wiki.extract}</P>
                <Text onPress={() => Linking.openURL(d.data!.wiki!.url)} style={{ color: colors.primary, marginTop: space.sm }}>Wikipedia</Text>
                <DataStamp source={d.data.wiki.attribution} fetchedAt={d.data.wiki.fetchedAt} />
              </Card>
            ) : (
              <P muted>{d.data?.wikiError || 'No encyclopedia entry for this place.'}</P>
            )}
            <Button title="Add to my itinerary" icon="add" onPress={addToTrip} style={{ marginTop: space.md }} />
            {d.data?.destination && (
              <Button title={`More in ${d.data.destination.name}`} variant="ghost" onPress={() => router.push({ pathname: '/destination/details', params: { id: d.data!.destination.id } })} />
            )}
            <DataStamp source="Location data © OpenStreetMap contributors" />
          </>
        )}
      </StateView>
    </Screen>
  );
}
