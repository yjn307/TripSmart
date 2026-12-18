// Screen 19 — Edit itinerary: reorder, retime, move, add and remove activities.
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Modal, Pressable, Text, View } from 'react-native';
import { Button, Card, Chip, Chips, Field, Icon, InlineError, P, Row, Screen, StateView } from '@/components/ui';
import { useAsync } from '@/hooks/useAsync';
import { api } from '@/lib/api';
import type { Activity } from '@/lib/types';
import { endTime, niceDate } from '@/lib/format';
import { colors, radius, space } from '@/theme';

export default function EditItinerary() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const it = useAsync(() => api.getItinerary(id), [id], { onFocus: false });
  const [dayIdx, setDayIdx] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Activity | null>(null);
  const [form, setForm] = useState({ startTime: '', duration: '', notes: '' });
  const [newName, setNewName] = useState('');
  const days = it.data?.days || [];
  const day = days[dayIdx];

  async function act(fn: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
      await it.reload();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  function move(i: number, dir: -1 | 1) {
    if (!day) return;
    const ids = day.activities.map((a) => a.id);
    const j = i + dir;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    act(() => api.reorderActivities(day.id, ids));
  }

  function openEdit(a: Activity) {
    setEditing(a);
    setForm({ startTime: a.startTime, duration: String(a.duration), notes: a.notes });
  }

  async function saveEdit() {
    if (!editing) return;
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(form.startTime)) return Alert.alert('Invalid time', 'Use 24-hour HH:MM, e.g. 14:30.');
    const duration = Number(form.duration);
    if (!Number.isInteger(duration) || duration < 15 || duration > 600) return Alert.alert('Invalid duration', 'Between 15 and 600 minutes.');
    const a = editing;
    setEditing(null);
    await act(() => api.updateActivity({ activityId: a.id, startTime: form.startTime, duration, notes: form.notes }));
  }

  function moveToDay(a: Activity) {
    Alert.alert('Move to which day?', undefined, [
      ...days.map((d, i) => ({ text: `Day ${i + 1} · ${niceDate(d.date)}`, onPress: () => act(() => api.moveActivityToDay(a.id, d.id)) })).filter((_, i) => i !== dayIdx).slice(0, 6),
      { text: 'Cancel', style: 'cancel' as const },
    ]);
  }

  return (
    <Screen title="Edit itinerary">
      <StateView loading={it.loading} error={it.error} onRetry={it.reload} empty={!days.length} emptyText="Generate an itinerary first.">
        {!it.data?.canEdit && <InlineError message="You have view-only access to this trip." />}
        {error && <InlineError message={error} />}
        <Chips>
          {days.map((d, i) => <Chip key={d.id} label={`Day ${i + 1}`} selected={i === dayIdx} onPress={() => setDayIdx(i)} />)}
        </Chips>
        {day && (
          <>
            <P muted style={{ marginBottom: space.sm }}>{niceDate(day.date, true)} · reorder with the arrows; times re-flow automatically.</P>
            {day.activities.map((a, i) => (
              <Card key={a.id} style={{ paddingVertical: space.md }}>
                <Row>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontWeight: '600', color: colors.text }}>{a.startTime}–{endTime(a.startTime, a.duration)}  {a.name}</Text>
                    {a.notes ? <P muted numberOfLines={1}>{a.notes}</P> : null}
                  </View>
                  <Pressable disabled={busy || i === 0} onPress={() => move(i, -1)} hitSlop={8}><Icon name="arrow-up" color={i === 0 ? colors.border : colors.primary} /></Pressable>
                  <Pressable disabled={busy || i === day.activities.length - 1} onPress={() => move(i, 1)} hitSlop={8}><Icon name="arrow-down" color={i === day.activities.length - 1 ? colors.border : colors.primary} /></Pressable>
                </Row>
                <Row style={{ marginTop: space.sm }}>
                  <Button small title="Edit" variant="secondary" onPress={() => openEdit(a)} disabled={busy} />
                  <Button small title="Move day" variant="secondary" onPress={() => moveToDay(a)} disabled={busy || days.length < 2} />
                  <Button small title="Remove" variant="ghost" onPress={() => Alert.alert('Remove activity?', a.name, [{ text: 'Cancel', style: 'cancel' }, { text: 'Remove', style: 'destructive', onPress: () => act(() => api.deleteActivity(a.id)) }])} disabled={busy} />
                </Row>
              </Card>
            ))}
            <Card>
              <Field label="Add a custom activity" value={newName} onChangeText={setNewName} placeholder="e.g. Lunch at the market" maxLength={120} />
              <Button title="Add to this day" icon="add" small onPress={() => { if (newName.trim()) { const n = newName; setNewName(''); act(() => api.addActivity({ dayId: day.id, name: n.trim() })); } }} disabled={busy || !newName.trim()} />
            </Card>
            <Button title="Optimize routes (group nearby stops)" icon="git-network-outline" variant="secondary" loading={busy} onPress={() => act(() => api.optimizeItinerary(id))} />
          </>
        )}
      </StateView>

      <Modal visible={!!editing} transparent animationType="slide" onRequestClose={() => setEditing(null)}>
        <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.3)' }}>
          <View style={{ backgroundColor: '#fff', padding: space.lg, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg }}>
            <Text style={{ fontSize: 18, fontWeight: '700', marginBottom: space.md }}>{editing?.name}</Text>
            <Row style={{ alignItems: 'flex-start' }}>
              <View style={{ flex: 1 }}><Field label="Start (HH:MM)" value={form.startTime} onChangeText={(t) => setForm({ ...form, startTime: t })} keyboardType="numbers-and-punctuation" /></View>
              <View style={{ flex: 1 }}><Field label="Minutes" value={form.duration} onChangeText={(t) => setForm({ ...form, duration: t })} keyboardType="number-pad" /></View>
            </Row>
            <Field label="Notes" value={form.notes} onChangeText={(t) => setForm({ ...form, notes: t })} multiline maxLength={500} />
            <Row>
              <Button title="Cancel" variant="secondary" onPress={() => setEditing(null)} style={{ flex: 1 }} />
              <Button title="Save" onPress={saveEdit} style={{ flex: 1 }} />
            </Row>
            <View style={{ height: space.lg }} />
          </View>
        </View>
      </Modal>
    </Screen>
  );
}
