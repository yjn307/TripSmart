// Admin screen 8 — Application settings: global configuration + audit log of admin actions.
import { useEffect, useState, type FormEvent } from 'react';
import { call, fmt } from '../api';
import { Page, State, useLoad } from '../ui';

type S = { defaultDailyActivityLimit: number; cacheTtlHours: number; rainProbabilityThreshold: number; budgetWarningPercent: number; maintenanceMessage: string; simulateApiFailure: string[] };
const APIS = ['open-meteo', 'open-meteo-geocoding', 'mediawiki', 'frankfurter', 'nager-date', 'overpass'];

export default function Settings() {
  const r = useLoad(() => call<{ settings: S; auditLog: { id: string; admin: string; action: string; details: unknown; at: string }[] }>('adminGetSettings'));
  const [form, setForm] = useState<S | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- hydrate form from server
    if (r.data) setForm(r.data.settings);
  }, [r.data]);

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!form) return;
    setBusy(true);
    setMsg(null);
    try {
      await call('adminUpdateSettings', { settings: form });
      setMsg({ ok: true, text: 'Settings saved.' });
      r.reload();
    } catch (err: any) {
      setMsg({ ok: false, text: err.message });
    } finally {
      setBusy(false);
    }
  }

  const num = (k: keyof S) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => f && { ...f, [k]: Number(e.target.value) });

  return (
    <Page title="Application settings">
      <State loading={r.loading} error={r.error} onRetry={r.reload}>
        {form && (
          <form className="card form" onSubmit={save}>
            <label>Default activities per day<input type="number" min={1} max={8} value={form.defaultDailyActivityLimit} onChange={num('defaultDailyActivityLimit')} /></label>
            <label>API cache lifetime (hours)<input type="number" min={1} max={168} value={form.cacheTtlHours} onChange={num('cacheTtlHours')} /></label>
            <label>Rain threshold (% precipitation probability)<input type="number" min={10} max={100} value={form.rainProbabilityThreshold} onChange={num('rainProbabilityThreshold')} /></label>
            <label>Budget warning at (% of budget)<input type="number" min={50} max={100} value={form.budgetWarningPercent} onChange={num('budgetWarningPercent')} /></label>
            <label>Maintenance banner (shown on the app’s Home screen)<input value={form.maintenanceMessage} maxLength={200} onChange={(e) => setForm({ ...form, maintenanceMessage: e.target.value })} /></label>
            <fieldset>
              <legend>Simulate API failure (for testing error states)</legend>
              {APIS.map((a) => (
                <label className="inline" key={a}>
                  <input
                    type="checkbox"
                    checked={form.simulateApiFailure.includes(a)}
                    onChange={(e) => setForm({ ...form, simulateApiFailure: e.target.checked ? [...form.simulateApiFailure, a] : form.simulateApiFailure.filter((x) => x !== a) })}
                  />{' '}
                  {a}
                </label>
              ))}
            </fieldset>
            {msg && <div className={`alert ${msg.ok ? 'ok' : 'error'}`}>{msg.text}</div>}
            <button className="primary" disabled={busy}>{busy ? 'Saving…' : 'Save settings'}</button>
          </form>
        )}
        <h2>Audit log</h2>
        <table>
          <thead><tr><th>Time</th><th>Admin</th><th>Action</th><th>Details</th></tr></thead>
          <tbody>
            {r.data?.auditLog.map((l) => (
              <tr key={l.id}><td>{fmt(l.at)}</td><td>{l.admin}</td><td>{l.action}</td><td className="small mono">{JSON.stringify(l.details)}</td></tr>
            ))}
          </tbody>
        </table>
      </State>
    </Page>
  );
}
