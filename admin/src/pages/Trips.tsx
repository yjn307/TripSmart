// Admin screen 4 — Trip management: review trip metadata (no private expense details).
import { useState } from 'react';
import { call, fmt } from '../api';
import { Badge, Page, State, useLoad } from '../ui';

type T = { id: string; title: string; owner: string; destination: string; country: string; startDate: string; endDate: string; currency: string; hasItinerary: boolean; createdAt: string };

export default function Trips() {
  const [page, setPage] = useState(0);
  const r = useLoad(() => call<{ trips: T[]; total: number }>('adminListTrips', { page }), [page]);
  return (
    <Page title="Trips" actions={<button onClick={r.reload}>Refresh</button>}>
      <State loading={r.loading} error={r.error} onRetry={r.reload} empty={!r.data?.trips.length}>
        <table>
          <thead><tr><th>Trip</th><th>Owner</th><th>Destination</th><th>Dates</th><th>Currency</th><th>Itinerary</th><th>Created</th></tr></thead>
          <tbody>
            {r.data?.trips.map((t) => (
              <tr key={t.id}>
                <td>{t.title}</td>
                <td>{t.owner}</td>
                <td>{t.destination}{t.country ? `, ${t.country}` : ''}</td>
                <td>{t.startDate} → {t.endDate}</td>
                <td>{t.currency}</td>
                <td>{t.hasItinerary ? <Badge tone="ok">yes</Badge> : <Badge>no</Badge>}</td>
                <td>{fmt(t.createdAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="pager">
          <button disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</button>
          <span className="muted">Page {page + 1} · {r.data?.total} trips</span>
          <button disabled={(page + 1) * 25 >= (r.data?.total || 0)} onClick={() => setPage(page + 1)}>Next</button>
        </div>
      </State>
    </Page>
  );
}
