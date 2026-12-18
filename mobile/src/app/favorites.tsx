// Screen 12 — Favorites: manage saved destinations and attractions.
import { router } from 'expo-router';
import { Pressable } from 'react-native';
import { Card, H2, Icon, ListItem, Screen, StateView } from '@/components/ui';
import { useAsync } from '@/hooks/useAsync';
import { api } from '@/lib/api';
import { CATEGORY_ICON, titleCase } from '@/lib/format';
import { colors, space } from '@/theme';

export default function Favorites() {
  const f = useAsync(() => api.listFavorites(), []);
  const dests = (f.data?.favorites || []).filter((x) => x.destination);
  const atts = (f.data?.favorites || []).filter((x) => x.attraction);

  async function remove(kind: 'destination' | 'attraction', id: string, favId: string) {
    f.setData((d) => d && { favorites: d.favorites.filter((x) => x.id !== favId) });
    try {
      await api.toggleFavorite(kind, id);
    } catch {
      f.reload();
    }
  }

  const removeBtn = (onPress: () => void) => (
    <Pressable onPress={onPress} hitSlop={10} accessibilityLabel="Remove favorite">
      <Icon name="heart-dislike-outline" color={colors.danger} />
    </Pressable>
  );

  return (
    <Screen title="Favorites" onRefresh={f.refresh} refreshing={f.refreshing}>
      <StateView loading={f.loading} error={f.error} onRetry={f.reload} empty={!f.data?.favorites.length} emptyText="Tap the heart on a destination or attraction to save it here." emptyIcon="heart-outline">
        {dests.length > 0 && <H2 style={{ marginTop: 0 }}>Destinations</H2>}
        {dests.length > 0 && (
          <Card style={{ paddingVertical: space.sm }}>
            {dests.map((x) => (
              <ListItem key={x.id} icon="location-outline" image={x.destination!.image} title={x.destination!.name} subtitle={x.destination!.country}
                onPress={() => router.push({ pathname: '/destination/details', params: { id: x.destination!.id } })}
                right={removeBtn(() => remove('destination', x.destination!.id, x.id))} />
            ))}
          </Card>
        )}
        {atts.length > 0 && <H2>Attractions</H2>}
        {atts.length > 0 && (
          <Card style={{ paddingVertical: space.sm }}>
            {atts.map((x) => (
              <ListItem key={x.id} icon={CATEGORY_ICON[x.attraction!.category] || 'star-outline'} image={x.attraction!.image} title={x.attraction!.name} subtitle={titleCase(x.attraction!.category)}
                onPress={() => router.push(`/attraction/${x.attraction!.id}`)}
                right={removeBtn(() => remove('attraction', x.attraction!.id, x.id))} />
            ))}
          </Card>
        )}
      </StateView>
    </Screen>
  );
}
