// Screen 26 — Packing checklist: suggestions + manual items, completion persisted on the server.
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { Badge, Button, Card, Field, H2, Icon, InlineError, P, ProgressBar, Row, Screen, StateView } from '@/components/ui';
import { useAsync } from '@/hooks/useAsync';
import { api } from '@/lib/api';
import type { PackingItem } from '@/lib/types';
import { titleCase } from '@/lib/format';
import { colors, space } from '@/theme';

export default function Packing() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const p = useAsync(() => api.listPackingItems(id), [id]);
  const [label, setLabel] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const items = p.data?.items || [];
  const canEdit = !!p.data?.canEdit;
  const done = items.filter((i) => i.completed).length;
  const groups = items.reduce<Record<string, PackingItem[]>>((acc, i) => ((acc[i.category] = acc[i.category] || []).push(i), acc), {});

  async function toggle(item: PackingItem) {
    if (!canEdit) return;
    // optimistic update, rolled back on failure
    p.setData((d) => d && { ...d, items: d.items.map((x) => (x.id === item.id ? { ...x, completed: !x.completed } : x)) });
    try {
      await api.updatePackingItem(item.id, { completed: !item.completed });
    } catch (e: any) {
      setError(e.message);
      p.reload();
    }
  }

  async function generate() {
    setBusy(true);
    setError(null);
    try {
      const r = await api.generatePackingList(id);
      p.setData((d) => d && { ...d, items: r.items });
      Alert.alert('Suggestions added', `${r.added} new item(s).${r.usedForecast ? (r.rainy ? ' Rain is forecast — umbrella added.' : ' Based on the forecast.') : ' Forecast not available yet, so we used general items.'}`);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function add() {
    if (!label.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const r = await api.addPackingItem(id, label.trim());
      setLabel('');
      p.setData((d) => d && { ...d, items: [...d.items, r.item] });
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function remove(item: PackingItem) {
    p.setData((d) => d && { ...d, items: d.items.filter((x) => x.id !== item.id) });
    try {
      await api.deletePackingItem(item.id);
    } catch (e: any) {
      setError(e.message);
      p.reload();
    }
  }

  return (
    <Screen title="Packing" onRefresh={p.refresh} refreshing={p.refreshing}>
      <StateView loading={p.loading} error={p.error} onRetry={p.reload}>
        {error && <InlineError message={error} />}
        {items.length > 0 && (
          <Card>
            <P style={{ fontWeight: '600', marginBottom: space.sm }}>{done} of {items.length} packed</P>
            <ProgressBar percent={(done / items.length) * 100} warn={101} />
          </Card>
        )}
        {canEdit && (
          <>
            <Button title={items.length ? 'Add more suggestions' : 'Suggest items for this trip'} icon="sparkles-outline" variant={items.length ? 'secondary' : 'primary'} onPress={generate} loading={busy} />
            <Row style={{ marginTop: space.md, alignItems: 'flex-end' }}>
              <View style={{ flex: 1 }}><Field label="Add your own item" value={label} onChangeText={setLabel} placeholder="e.g. Noise-cancelling headphones" onSubmitEditing={add} maxLength={80} /></View>
              <Button title="Add" onPress={add} disabled={!label.trim() || busy} style={{ marginBottom: space.md }} />
            </Row>
          </>
        )}
        {items.length === 0 && <P muted style={{ textAlign: 'center', marginTop: space.lg }}>Your list is empty.</P>}
        {Object.entries(groups).map(([cat, list]) => (
          <View key={cat}>
            <H2>{titleCase(cat)}</H2>
            <Card style={{ paddingVertical: space.xs }}>
              {list.map((item) => (
                <Pressable key={item.id} onPress={() => toggle(item)} onLongPress={() => canEdit && Alert.alert('Remove item?', item.label, [{ text: 'Cancel', style: 'cancel' }, { text: 'Remove', style: 'destructive', onPress: () => remove(item) }])}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md }}>
                  <Icon name={item.completed ? 'checkbox' : 'square-outline'} color={item.completed ? colors.success : colors.muted} size={24} />
                  <Text style={{ flex: 1, fontSize: 16, color: item.completed ? colors.muted : colors.text, textDecorationLine: item.completed ? 'line-through' : 'none' }}>
                    {item.label}{item.quantity > 1 ? ` ×${item.quantity}` : ''}
                  </Text>
                  {item.source === 'manual' && <Badge label="mine" />}
                </Pressable>
              ))}
            </Card>
          </View>
        ))}
        {canEdit && items.length > 0 && <P muted style={{ fontSize: 12, marginTop: space.md }}>Long-press an item to remove it. New suggestions never delete items you added.</P>}
      </StateView>
    </Screen>
  );
}
