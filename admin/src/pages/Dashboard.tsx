// Admin screen 2 — Dashboard: user, trip and notification counts.
import { call } from '../api';
import { Page, State, useLoad } from '../ui';

type Stats = { users: number; disabled: number; trips: number; notifications: number; sent7: number; failed7: number; apiCalls24: number; apiFail24: number; activeDevices: number };

export default function Dashboard() {
  const s = useLoad(() => call<Stats>('adminStats'));
  const tiles: [string, number | undefined, string?][] = [
    ['Users', s.data?.users, `${s.data?.disabled ?? 0} disabled`],
    ['Trips', s.data?.trips],
    ['Active devices', s.data?.activeDevices],
    ['Notifications (all time)', s.data?.notifications],
    ['Delivered / sent (7 d)', s.data?.sent7],
    ['Failed pushes (7 d)', s.data?.failed7],
    ['API calls (24 h)', s.data?.apiCalls24],
    ['API failures (24 h)', s.data?.apiFail24],
  ];
  return (
    <Page title="Dashboard" actions={<button onClick={s.reload}>Refresh</button>}>
      <State loading={s.loading} error={s.error} onRetry={s.reload}>
        <div className="tiles">
          {tiles.map(([label, value, sub]) => (
            <div className="tile" key={label}>
              <div className="tile-value">{value ?? '—'}</div>
              <div className="tile-label">{label}</div>
              {sub && <div className="muted small">{sub}</div>}
            </div>
          ))}
        </div>
      </State>
    </Page>
  );
}
