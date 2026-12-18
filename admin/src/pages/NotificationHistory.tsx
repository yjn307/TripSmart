// Admin screen 7 — Notification history: delivery status, Expo tickets and receipts.
import { useState } from 'react';
import { call, fmt } from '../api';
import { Badge, Page, State, statusTone, useLoad } from '../ui';

type N = { id: string; type: string; title: string; message: string; recipient: string; deliveryStatus: string; createdAt: string; readAt: string | null; tickets: { status: string; receipt: string | null; error: string | null }[]; error: string | null };
const STATUSES = ['pending', 'sent', 'delivered', 'failed', 'opted_out', 'no_devices'];
const TYPES = ['trip_reminder', 'weather_alert', 'budget_warning', 'trip_invitation', 'itinerary_ready', 'admin_message'];

export default function NotificationHistory() {
  const [status, setStatus] = useState('');
  const [type, setType] = useState('');
  const r = useLoad(() => call<{ notifications: N[] }>('adminNotificationHistory', { status: status || undefined, type: type || undefined }), [status, type]);
  return (
    <Page title="Notification history" actions={<button onClick={r.reload}>Refresh</button>}>
      <div className="toolbar">
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">Any status</option>
          {STATUSES.map((s) => <option key={s}>{s}</option>)}
        </select>
        <select value={type} onChange={(e) => setType(e.target.value)}>
          <option value="">Any type</option>
          {TYPES.map((s) => <option key={s}>{s}</option>)}
        </select>
      </div>
      <State loading={r.loading} error={r.error} onRetry={r.reload} empty={!r.data?.notifications.length}>
        <table>
          <thead><tr><th>Time</th><th>Recipient</th><th>Type</th><th>Title</th><th>Status</th><th>Devices</th><th>Read</th></tr></thead>
          <tbody>
            {r.data?.notifications.map((n) => (
              <tr key={n.id}>
                <td>{fmt(n.createdAt)}</td>
                <td>{n.recipient}</td>
                <td>{n.type}</td>
                <td title={n.message}>{n.title}</td>
                <td><Badge tone={statusTone(n.deliveryStatus)}>{n.deliveryStatus}</Badge>{n.error && <div className="small bad">{n.error}</div>}</td>
                <td className="small">
                  {n.tickets.length ? n.tickets.map((t, i) => <div key={i}>{t.status}{t.receipt ? ` → ${t.receipt}` : ''}{t.error ? ` (${t.error})` : ''}</div>) : '—'}
                </td>
                <td>{n.readAt ? fmt(n.readAt) : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </State>
    </Page>
  );
}
