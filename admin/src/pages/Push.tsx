// Admin screen 5 — Push notifications: send an authorised custom alert to one user or broadcast to all.
import { useState, type FormEvent } from 'react';
import { call } from '../api';
import { Page } from '../ui';

export default function Push() {
  const [mode, setMode] = useState<'user' | 'all'>('user');
  const [email, setEmail] = useState('');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (mode === 'all' && !window.confirm(`Broadcast “${title}” to EVERY active user?\n\nThis cannot be undone.`)) return;
    setBusy(true);
    setMsg(null);
    try {
      if (mode === 'all') {
        const r = await call<{ recipients: number }>('adminBroadcast', { title, body, confirm: true });
        setMsg({ ok: true, text: `Broadcast queued for ${r.recipients} user(s). Check Notification history for delivery.` });
      } else {
        const r = await call<{ notification: { deliveryStatus: string } | null; deduplicated: boolean }>('sendPushNotification', { email, title, body });
        setMsg({ ok: true, text: r.deduplicated ? 'Skipped: duplicate.' : `Sent — status: ${r.notification?.deliveryStatus}` });
      }
      setTitle('');
      setBody('');
    } catch (err: any) {
      setMsg({ ok: false, text: err.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Page title="Send notification">
      <form className="card form" onSubmit={submit}>
        <div className="seg">
          <button type="button" className={mode === 'user' ? 'on' : ''} onClick={() => setMode('user')}>One user</button>
          <button type="button" className={mode === 'all' ? 'on' : ''} onClick={() => setMode('all')}>Broadcast to all</button>
        </div>
        {mode === 'user' && <label>Recipient email<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>}
        <label>Title<input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} required /></label>
        <label>Message<textarea value={body} onChange={(e) => setBody(e.target.value)} maxLength={240} rows={3} required /></label>
        <p className="muted small">{body.length}/240 · Users who turned off “Announcements” keep it in their in-app history but don’t get a push.</p>
        {msg && <div className={`alert ${msg.ok ? 'ok' : 'error'}`}>{msg.text}</div>}
        <button className={mode === 'all' ? 'danger' : 'primary'} disabled={busy}>{busy ? 'Sending…' : mode === 'all' ? 'Broadcast…' : 'Send'}</button>
      </form>
    </Page>
  );
}
