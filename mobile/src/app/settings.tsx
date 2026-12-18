// Screen 30 — Settings: notification preferences (respected server-side) and push registration.
import * as Notifications from 'expo-notifications';
import { Fragment, useEffect, useState } from 'react';
import { Linking } from 'react-native';
import { Button, Card, Divider, H2, InlineError, P, Screen, StateView, ToggleRow } from '@/components/ui';
import { useAsync } from '@/hooks/useAsync';
import { api } from '@/lib/api';
import { registerForPush } from '@/lib/push';
import { colors, space } from '@/theme';

const ALERTS: { key: string; label: string; hint: string }[] = [
  { key: 'tripReminders', label: 'Upcoming trip reminders', hint: '3 days before departure' },
  { key: 'weather', label: 'Weather alerts', hint: 'Rain expected tomorrow during a trip' },
  { key: 'budget', label: 'Budget warnings', hint: 'When spending passes 80%' },
  { key: 'invitations', label: 'Trip invitations', hint: 'When someone invites you' },
  { key: 'itinerary', label: 'Itinerary ready', hint: 'When a plan finishes generating' },
  { key: 'admin', label: 'Announcements', hint: 'Messages from the TripSmart team' },
];

export default function Settings() {
  const prefs = useAsync(() => api.getPreferences(), [], { onFocus: false });
  const [alerts, setAlerts] = useState<Record<string, boolean>>({});
  const [perm, setPerm] = useState<string>('unknown');
  const [pushMsg, setPushMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- hydrate the form once the server data arrives
    if (prefs.data) setAlerts(prefs.data.alerts);
  }, [prefs.data]);
  useEffect(() => {
    Notifications.getPermissionsAsync().then((p) => setPerm(p.status)).catch(() => {});
  }, []);

  async function toggle(key: string, value: boolean) {
    const prev = alerts;
    setAlerts({ ...alerts, [key]: value });
    try {
      await api.updatePreferences({ alerts: { [key]: value } });
    } catch (e: any) {
      setAlerts(prev);
      setError(e.message);
    }
  }

  async function enablePush() {
    setBusy(true);
    const r = await registerForPush({ prompt: true });
    setBusy(false);
    setPerm((await Notifications.getPermissionsAsync()).status);
    setPushMsg(r.status === 'registered' ? 'This device is registered for push notifications.' : r.message || r.status);
  }

  return (
    <Screen title="Settings">
      <StateView loading={prefs.loading} error={prefs.error} onRetry={prefs.reload}>
        {error && <InlineError message={error} />}
        <H2 style={{ marginTop: 0 }}>Push notifications</H2>
        <Card>
          <P>Status on this device: <P style={{ fontWeight: '700', color: perm === 'granted' ? colors.success : colors.danger }}>{perm}</P></P>
          {pushMsg && <P muted style={{ marginTop: space.sm }}>{pushMsg}</P>}
          <Button title="Register this device" icon="notifications-outline" variant="secondary" onPress={enablePush} loading={busy} style={{ marginTop: space.md }} />
          {perm === 'denied' && <Button title="Open system settings" variant="ghost" onPress={() => Linking.openSettings()} />}
        </Card>
        <H2>Alert types</H2>
        <Card>
          {ALERTS.map((a, i) => (
            <Fragment key={a.key}>
              {i > 0 && <Divider />}
              <ToggleRow label={a.label} hint={a.hint} value={alerts[a.key] !== false} onChange={(v) => toggle(a.key, v)} />
            </Fragment>
          ))}
        </Card>
        <P muted style={{ fontSize: 12 }}>Turned-off alerts still appear in your notification center but are not pushed to your phone.</P>
      </StateView>
    </Screen>
  );
}
