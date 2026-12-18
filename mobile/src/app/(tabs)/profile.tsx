// Screen 29 — Profile: edit personal information and travel interests.
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { Button, Card, Chip, Chips, Field, H2, Icon, InlineError, ListItem, P, Screen, StateView } from '@/components/ui';
import { useAsync } from '@/hooks/useAsync';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { titleCase } from '@/lib/format';
import { colors, space } from '@/theme';

export default function Profile() {
  const { user, updateProfile, signOut } = useAuth();
  const prefs = useAsync(() => api.getPreferences(), [], { onFocus: false });
  const [name, setName] = useState(user?.displayName || '');
  const [interests, setInterests] = useState<string[]>([]);
  const [homeCurrency, setHomeCurrency] = useState('USD');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the session can finish restoring after first render
    if (user?.displayName) setName(user.displayName);
  }, [user?.displayName]);

  useEffect(() => {
    if (prefs.data) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- hydrate the form once the server data arrives
      setInterests(prefs.data.interests);
      setHomeCurrency(prefs.data.homeCurrency);
    }
  }, [prefs.data]);

  async function save() {
    if (!name.trim()) return setError('Name can’t be empty.');
    if (!/^[A-Za-z]{3}$/.test(homeCurrency)) return setError('Home currency must be a 3-letter code like USD.');
    setSaving(true);
    setError(null);
    try {
      await updateProfile({ displayName: name });
      await api.updatePreferences({ interests, homeCurrency: homeCurrency.toUpperCase() });
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  }

  const toggle = (i: string) => setInterests((cur) => (cur.includes(i) ? cur.filter((x) => x !== i) : [...cur, i]));

  return (
    <Screen edges={[]}>
      <View style={{ alignItems: 'center', marginBottom: space.lg }}>
        <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: '#fff', fontSize: 28, fontWeight: '700' }}>{(user?.displayName || user?.email || '?').charAt(0).toUpperCase()}</Text>
        </View>
        <P muted style={{ marginTop: space.sm }}>{user?.email}</P>
      </View>

      <StateView loading={prefs.loading} error={prefs.error} onRetry={prefs.reload}>
        {error && <InlineError message={error} />}
        <Field label="Display name" value={name} onChangeText={setName} maxLength={60} />
        <Field label="Home currency" value={homeCurrency} onChangeText={(t) => setHomeCurrency(t.toUpperCase())} autoCapitalize="characters" maxLength={3} hint="Used as the default for new trips and the converter." />
        <Text style={{ fontWeight: '600', marginBottom: 6, color: colors.text }}>Travel interests</Text>
        <Chips>
          {prefs.data?.availableInterests.map((i) => <Chip key={i} label={titleCase(i)} selected={interests.includes(i)} onPress={() => toggle(i)} />)}
        </Chips>
        <Button title={saved ? 'Saved ✓' : 'Save profile'} onPress={save} loading={saving} />
      </StateView>

      <H2>More</H2>
      <Card style={{ paddingVertical: space.sm }}>
        <ListItem icon="heart-outline" title="Favorites" onPress={() => router.push('/favorites')} />
        <ListItem icon="swap-horizontal-outline" title="Currency converter" onPress={() => router.push('/currency')} />
        <ListItem icon="settings-outline" title="Settings & notifications" onPress={() => router.push('/settings')} />
      </Card>
      <Button
        title="Sign out"
        variant="secondary"
        icon="log-out-outline"
        onPress={() =>
          Alert.alert('Sign out?', 'You will stop receiving notifications on this device.', [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Sign out', style: 'destructive', onPress: async () => { await signOut(); router.replace('/login'); } },
          ])
        }
      />
      <View style={{ alignItems: 'center', marginTop: space.lg }}>
        <Icon name="information-circle-outline" color={colors.muted} size={16} />
        <P muted style={{ fontSize: 12, textAlign: 'center' }}>Data: Open-Meteo, Wikipedia, Frankfurter, Nager.Date, © OpenStreetMap contributors.</P>
      </View>
    </Screen>
  );
}
