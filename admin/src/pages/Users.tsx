// Admin screen 3 — User management: view and disable accounts (confirmation required).
import { useState } from 'react';
import { call, fmt } from '../api';
import { Badge, Page, State, useLoad } from '../ui';

type U = { id: string; email: string; displayName: string; disabled: boolean; emailVerified: boolean; createdAt: string };

export default function Users() {
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const [msg, setMsg] = useState<string | null>(null);
  const r = useLoad(() => call<{ users: U[]; total: number }>('adminListUsers', { search: query, page }), [query, page]);

  async function setDisabled(u: U, disabled: boolean) {
    const verb = disabled ? 'Disable' : 'Re-enable';
    if (!window.confirm(`${verb} ${u.email}?${disabled ? '\n\nThey will be signed out everywhere and stop receiving notifications.' : ''}`)) return;
    try {
      await call('adminSetUserDisabled', { userId: u.id, disabled, confirm: true });
      setMsg(`${u.email} ${disabled ? 'disabled' : 're-enabled'}.`);
      r.reload();
    } catch (e: any) {
      setMsg(e.message);
    }
  }

  return (
    <Page title="Users">
      <form className="toolbar" onSubmit={(e) => { e.preventDefault(); setPage(0); setQuery(search); }}>
        <input placeholder="Search by email" value={search} onChange={(e) => setSearch(e.target.value)} />
        <button>Search</button>
      </form>
      {msg && <div className="alert">{msg}</div>}
      <State loading={r.loading} error={r.error} onRetry={r.reload} empty={!r.data?.users.length}>
        <table>
          <thead><tr><th>Email</th><th>Name</th><th>Joined</th><th>Status</th><th /></tr></thead>
          <tbody>
            {r.data?.users.map((u) => (
              <tr key={u.id}>
                <td>{u.email}</td>
                <td>{u.displayName || '—'}</td>
                <td>{fmt(u.createdAt)}</td>
                <td>{u.disabled ? <Badge tone="bad">disabled</Badge> : <Badge tone="ok">active</Badge>}</td>
                <td className="right">
                  {u.disabled ? <button onClick={() => setDisabled(u, false)}>Enable</button> : <button className="danger" onClick={() => setDisabled(u, true)}>Disable</button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="pager">
          <button disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</button>
          <span className="muted">Page {page + 1} · {r.data?.total} users</span>
          <button disabled={(page + 1) * 25 >= (r.data?.total || 0)} onClick={() => setPage(page + 1)}>Next</button>
        </div>
      </State>
    </Page>
  );
}
