// Screen 3 — Login.
import { Link, router } from 'expo-router';
import { useState } from 'react';
import { Text } from 'react-native';
import { Button, Field, H1, InlineError, P, Screen } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { colors, space } from '@/theme';

export default function Login() {
  const { signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!email.trim() || !password) return setError('Enter your email and password.');
    setBusy(true);
    setError(null);
    try {
      await signIn(email, password);
      router.replace('/home');
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen edges={['bottom']}>
      <H1>Welcome back</H1>
      <P muted style={{ marginBottom: space.xl }}>Sign in to see your trips.</P>
      {error && <InlineError message={error} />}
      <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" textContentType="emailAddress" />
      <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="password" textContentType="password" onSubmitEditing={submit} />
      <Button title="Sign in" onPress={submit} loading={busy} />
      <Link href="/forgot-password" style={{ color: colors.primary, textAlign: 'center', marginTop: space.lg }}>Forgot password?</Link>
      <Text style={{ textAlign: 'center', marginTop: space.xl, color: colors.muted }}>
        New here? <Link href="/register" style={{ color: colors.primary, fontWeight: '600' }}>Create an account</Link>
      </Text>
    </Screen>
  );
}
