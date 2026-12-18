// Admin screen 1 — Login: authenticate, then verify the admin role on the server.
import { useState, type FormEvent } from 'react';
import { call, Parse } from '../api';

export default function Login({ onAuthed }: { onAuthed: (name: string) => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await Parse.User.logIn(email.trim().toLowerCase(), password);
      const r = await call<{ displayName: string }>('adminCheck');
      onAuthed(r.displayName);
    } catch (err: any) {
      await Parse.User.logOut().catch(() => {});
      setError(err.code === 101 ? 'Wrong email or password.' : err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login">
      <form onSubmit={submit} className="card">
        <h1>TripSmart Admin</h1>
        <p className="muted">Administrators only. Access is verified on the server.</p>
        {error && <div className="alert error">{error}</div>}
        <label>Email<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="username" /></label>
        <label>Password<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" /></label>
        <button className="primary" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
    </div>
  );
}
