// Screen 27 — Travel companions: invite and manage members (owner only, enforced server-side).
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { Badge, Button, Card, Chip, Chips, Field, H2, InlineError, ListItem, P, Row, Screen, StateView } from '@/components/ui';
import { useAsync } from '@/hooks/useAsync';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import type { Member } from '@/lib/types';
import { colors, space } from '@/theme';

export default function Companions() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const m = useAsync(() => api.listTripMembers(id), [id]);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'editor' | 'viewer'>('viewer');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  async function invite() {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) return setError('Enter a valid email.');
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      const r = await api.inviteTripMember(id, email.trim().toLowerCase(), role);
      setInfo(r.registered ? 'Invitation sent — they’ll get a notification.' : 'Invitation saved. It will appear when they sign up with that email.');
      setEmail('');
      m.reload();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  function manage(mem: Member) {
    Alert.alert(mem.displayName || mem.email, `Role: ${mem.role} · ${mem.status}`, [
      { text: mem.role === 'viewer' ? 'Make editor' : 'Make viewer', onPress: () => api.updateMemberRole(mem.id, mem.role === 'viewer' ? 'editor' : 'viewer').then(m.reload).catch((e) => setError(e.message)) },
      { text: 'Remove', style: 'destructive', onPress: () => api.removeTripMember(mem.id).then(m.reload).catch((e) => setError(e.message)) },
      { text: 'Cancel', style: 'cancel' },
    ]);
  }

  function leave(mem: Member) {
    Alert.alert('Leave this trip?', 'You will lose access until invited again.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Leave', style: 'destructive', onPress: () => api.removeTripMember(mem.id).then(() => router.replace('/trips')).catch((e) => setError(e.message)) },
    ]);
  }

  const me = m.data?.members.find((x) => x.userId === user?.id);
  const tone = (s: string) => (s === 'accepted' ? 'success' : s === 'pending' ? 'warn' : 'danger') as 'success' | 'warn' | 'danger';

  return (
    <Screen title="Companions" onRefresh={m.refresh} refreshing={m.refreshing}>
      <StateView loading={m.loading} error={m.error} onRetry={m.reload}>
        {error && <InlineError message={error} />}
        {info && <Card style={{ backgroundColor: colors.successSoft, borderColor: colors.successSoft }}><P>{info}</P></Card>}
        <Card style={{ paddingVertical: space.sm }}>
          <ListItem icon="star" title={m.data?.owner.displayName || 'Owner'} subtitle="Organiser" right={<Badge label="owner" />} />
          {m.data?.members.map((mem) => (
            <ListItem
              key={mem.id}
              icon="person-outline"
              title={mem.displayName || mem.email}
              subtitle={`${mem.role}${mem.displayName ? ` · ${mem.email}` : ''}`}
              right={<Badge label={mem.status} tone={tone(mem.status)} />}
              onPress={m.data?.canManage ? () => manage(mem) : undefined}
            />
          ))}
        </Card>
        {m.data?.members.length === 0 && <P muted>No companions yet.</P>}

        {m.data?.canManage ? (
          <>
            <H2>Invite someone</H2>
            <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" placeholder="friend@example.com" />
            <Text style={{ fontWeight: '600', color: colors.text, marginBottom: 6 }}>Access</Text>
            <Chips>
              <Chip label="Viewer — can see the plan" selected={role === 'viewer'} onPress={() => setRole('viewer')} />
              <Chip label="Editor — can edit plan & expenses" selected={role === 'editor'} onPress={() => setRole('editor')} />
            </Chips>
            <Button title="Send invitation" icon="paper-plane-outline" onPress={invite} loading={busy} />
            <P muted style={{ fontSize: 12, marginTop: space.md }}>Tap a companion to change their role or remove them.</P>
          </>
        ) : (
          <View style={{ marginTop: space.md }}>
            <P muted>Only the organiser can invite people.</P>
            {me && <Row style={{ marginTop: space.md }}><Button title="Leave trip" variant="ghost" onPress={() => leave(me)} /></Row>}
          </View>
        )}
      </StateView>
    </Screen>
  );
}
