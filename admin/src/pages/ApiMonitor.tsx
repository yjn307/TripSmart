// Admin screen 6 — API monitoring: failures and usage logs for each external API.
import { useState } from 'react';
import { call, fmt } from '../api';
import { Badge, Page, State, useLoad } from '../ui';

type Log = { id: string; api: string; url: string; status: number; ok: boolean; durationMs: number; error: string | null; at: string };
type Sum = { api: string; calls: number; failures: number; avgMs: number };
const APIS = ['open-meteo', 'open-meteo-geocoding', 'mediawiki', 'frankfurter', 'nager-date', 'overpass', 'expo-push'];

export default function ApiMonitor() {
  const [api, setApi] = useState('');
  const [onlyFailures, setOnlyFailures] = useState(false);
  const r = useLoad(() => call<{ logs: Log[]; summary: Sum[] }>('adminApiLogs', { api: api || undefined, onlyFailures }), [api, onlyFailures]);
  return (
    <Page title="API monitoring" actions={<button onClick={r.reload}>Refresh</button>}>
      <State loading={r.loading} error={r.error} onRetry={r.reload}>
        <h2>Last 24 hours</h2>
        <table>
          <thead><tr><th>API</th><th>Calls</th><th>Failures</th><th>Failure rate</th><th>Avg latency</th></tr></thead>
          <tbody>
            {r.data?.summary.length ? r.data.summary.map((s) => (
              <tr key={s.api}>
                <td>{s.api}</td><td>{s.calls}</td><td>{s.failures}</td>
                <td><Badge tone={s.failures / s.calls > 0.2 ? 'bad' : s.failures ? 'warn' : 'ok'}>{Math.round((s.failures / s.calls) * 100)}%</Badge></td>
                <td>{s.avgMs} ms</td>
              </tr>
            )) : <tr><td colSpan={5} className="muted">No calls in the last 24 h (cached responses don’t count).</td></tr>}
          </tbody>
        </table>
        <h2>Recent calls</h2>
        <div className="toolbar">
          <select value={api} onChange={(e) => setApi(e.target.value)}>
            <option value="">All APIs</option>
            {APIS.map((a) => <option key={a}>{a}</option>)}
          </select>
          <label className="inline"><input type="checkbox" checked={onlyFailures} onChange={(e) => setOnlyFailures(e.target.checked)} /> Failures only</label>
        </div>
        <table>
          <thead><tr><th>Time</th><th>API</th><th>Status</th><th>ms</th><th>Error</th><th>URL</th></tr></thead>
          <tbody>
            {r.data?.logs.map((l) => (
              <tr key={l.id}>
                <td>{fmt(l.at)}</td><td>{l.api}</td>
                <td>{l.ok ? <Badge tone="ok">{l.status}</Badge> : <Badge tone="bad">{l.status || 'ERR'}</Badge>}</td>
                <td>{l.durationMs}</td><td>{l.error || ''}</td>
                <td className="url" title={l.url}>{l.url}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </State>
    </Page>
  );
}
