// Screen 4 — Registration.
import { Link, router } from 'expo-router';
import { useState } from 'react';
import { Text } from 'react-native';
import { Button, Field, H1, InlineError, P, Screen } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { colors, space } from '@/theme';

export default function Register() {
  const { signUp } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    const e: Record<string, string> = {};
    if (!name.trim()) e.name = 'Tell us what to call you.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) e.email = 'Enter a valid email.';
    if (password.length < 8) e.password = 'Use at least 8 characters.';
    else if (!/[0-9]/.test(password) || !/[A-Za-z]/.test(password)) e.password = 'Include letters and numbers.';
    if (confirm !== password) e.confirm = 'Passwords don’t match.';
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    setError(null);
    try {
      await signUp(email, password, name);
      router.replace('/home');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <H1>Create your account</H1>
      <P muted style={{ marginBottom: space.xl }}>Plan trips, track budgets and travel with friends.</P>
      {error && <InlineError message={error} />}
      <Field label="Name" value={name} onChangeText={setName} error={errors.name} autoComplete="name" />
      <Field label="Email" value={email} onChangeText={setEmail} error={errors.email} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
      <Field label="Password" value={password} onChangeText={setPassword} error={errors.password} secureTextEntry autoComplete="new-password" hint="At least 8 characters with letters and numbers." />
      <Field label="Confirm password" value={confirm} onChangeText={setConfirm} error={errors.confirm} secureTextEntry />
      <Button title="Create account" onPress={submit} loading={busy} />
      <Text style={{ textAlign: 'center', marginTop: space.xl, color: colors.muted }}>
        Already registered? <Link href="/login" style={{ color: colors.primary, fontWeight: '600' }}>Sign in</Link>
      </Text>
    </Screen>
  );
}
