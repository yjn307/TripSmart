// Screen 10 — Attractions: points of interest from OpenStreetMap, filterable by category.
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Card, Chip, Chips, DataStamp, Field, ListItem, Screen, StateView } from '@/components/ui';
import { useAsync } from '@/hooks/useAsync';
import { api } from '@/lib/api';
import { CATEGORY_ICON, titleCase } from '@/lib/format';
import { space } from '@/theme';

export default function Attractions() {
  const { destinationId, name } = useLocalSearchParams<{ destinationId: string; name?: string }>();
  const a = useAsync(() => api.getAttractions(destinationId), [destinationId], { onFocus: false });
  const [cat, setCat] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const cats = useMemo(() => [...new Set((a.data?.attractions || []).map((x) => x.category))].sort(), [a.data]);
  const list = (a.data?.attractions || []).filter((x) => (!cat || x.category === cat) && x.name.toLowerCase().includes(q.trim().toLowerCase()));

  return (
    <Screen title={name ? `Things to do in ${name}` : 'Attractions'} onRefresh={a.refresh} refreshing={a.refreshing}>
      <StateView loading={a.loading} error={a.error} onRetry={a.reload} empty={!a.data?.attractions.length} emptyText="No attractions found nearby." emptyIcon="map-outline">
        <Field label="Filter" value={q} onChangeText={setQ} placeholder="Search by name" />
        <Chips>
          <Chip label={`All (${a.data?.attractions.length || 0})`} selected={!cat} onPress={() => setCat(null)} />
          {cats.map((c) => <Chip key={c} label={titleCase(c)} icon={CATEGORY_ICON[c]} selected={cat === c} onPress={() => setCat(c)} />)}
        </Chips>
        <StateView loading={false} error={null} empty={!list.length} emptyText="Nothing matches that filter.">
          <Card style={{ paddingVertical: space.sm }}>
            {list.map((x) => (
              <ListItem
                key={x.id}
                icon={CATEGORY_ICON[x.category] || 'star-outline'}
                image={x.image}
                title={x.name}
                subtitle={`${titleCase(x.category)}${x.indoor ? ' · indoor' : ''}${x.openingHours ? ` · ${x.openingHours}` : ''}`}
                onPress={() => router.push(`/attraction/${x.id}`)}
              />
            ))}
          </Card>
        </StateView>
        <DataStamp source="© OpenStreetMap contributors (Overpass API) · photos: Wikimedia" fetchedAt={a.data?.fetchedAt} stale={a.data?.stale} />
      </StateView>
    </Screen>
  );
}
