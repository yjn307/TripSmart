// Screen 7 — Explore: discover destinations. Featured names are only search shortcuts;
// every result shown comes live from the Open-Meteo geocoding API.
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { Card, DataStamp, H2, Icon, ListItem, P, Screen } from '@/components/ui';
import { useAsync } from '@/hooks/useAsync';
import { api } from '@/lib/api';
import { colors, radius, space } from '@/theme';

const FEATURED = [
  { q: 'Lisbon', tag: 'Sunny coast & trams', icon: 'sunny-outline' },
  { q: 'Kyoto', tag: 'Temples & gardens', icon: 'leaf-outline' },
  { q: 'Mexico City', tag: 'Food & museums', icon: 'restaurant-outline' },
  { q: 'Reykjavik', tag: 'Nature & northern lights', icon: 'snow-outline' },
  { q: 'Rome', tag: 'History everywhere', icon: 'library-outline' },
  { q: 'Cape Town', tag: 'Mountains & ocean', icon: 'boat-outline' },
];

export default function Explore() {
  const favs = useAsync(() => api.listFavorites(), []);
  // Photos for the featured cities (optional — cards fall back to an icon).
  const photos = useAsync(() => api.getPlaceImages(FEATURED.map((f) => f.q)), [], { onFocus: false });
  const favDest = (favs.data?.favorites || []).filter((f) => f.destination).slice(0, 5);

  return (
    <Screen edges={[]} onRefresh={favs.refresh} refreshing={favs.refreshing}>
      <Pressable onPress={() => router.push('/destination/search')} style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, backgroundColor: '#fff', borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: space.md }}>
        <Icon name="search" color={colors.muted} />
        <Text style={{ color: colors.muted, fontSize: 16 }}>Search cities and destinations</Text>
      </Pressable>

      <H2>Featured</H2>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        {FEATURED.map((f) => (
          <Card key={f.q} style={{ width: '48%', marginBottom: 0, padding: 0, overflow: 'hidden' }} onPress={() => router.push({ pathname: '/destination/search', params: { q: f.q } })}>
            {photos.data?.images[f.q] ? (
              <Image source={{ uri: photos.data.images[f.q] }} style={{ width: '100%', height: 96 }} contentFit="cover" transition={200} />
            ) : (
              <View style={{ height: 96, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name={f.icon} color={colors.primary} size={28} />
              </View>
            )}
            <View style={{ padding: space.md }}>
              <Text style={{ fontSize: 16, fontWeight: '700', color: colors.text }}>{f.q}</Text>
              <P muted style={{ fontSize: 13 }}>{f.tag}</P>
            </View>
          </Card>
        ))}
      </View>
      {photos.data && Object.keys(photos.data.images).length > 0 && <DataStamp source="Photos: Wikimedia Commons" />}

      {favDest.length > 0 && (
        <>
          <H2>Your saved destinations</H2>
          <Card style={{ paddingVertical: space.sm }}>
            {favDest.map((f) => (
              <ListItem key={f.id} icon="heart" image={f.destination!.image} title={f.destination!.name} subtitle={f.destination!.country} onPress={() => router.push({ pathname: '/destination/details', params: { id: f.destination!.id } })} />
            ))}
          </Card>
        </>
      )}
    </Screen>
  );
}
