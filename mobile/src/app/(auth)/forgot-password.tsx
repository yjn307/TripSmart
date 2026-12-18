// Screen 5 — Forgot password (Parse sends the reset email; enable it in Back4App → Verification emails).
import { router } from 'expo-router';
import { useState } from 'react';
import { Button, Card, Field, H1, Icon, InlineError, P, Row, Screen } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { colors, space } from '@/theme';

export default function ForgotPassword() {
  const { resetPassword } = useAuth();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) return setError('Enter a valid email.');
    setBusy(true);
    setError(null);
    try {
      await resetPassword(email);
      setSent(true);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <H1>Reset password</H1>
      <P muted style={{ marginBottom: space.xl }}>We’ll email you a link to choose a new password.</P>
      {sent ? (
        <Card style={{ backgroundColor: colors.successSoft, borderColor: colors.successSoft }}>
          <Row>
            <Icon name="mail-outline" color={colors.success} />
            <P style={{ flex: 1 }}>If an account exists for {email.trim()}, a reset link is on its way.</P>
          </Row>
        </Card>
      ) : (
        <>
          {error && <InlineError message={error} />}
          <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" />
          <Button title="Send reset link" onPress={submit} loading={busy} />
        </>
      )}
      <Button title="Back to sign in" variant="ghost" onPress={() => router.replace('/login')} style={{ marginTop: space.md }} />
    </Screen>
  );
}
