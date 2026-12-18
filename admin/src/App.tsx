import { useEffect, useState } from 'react';
import { call, Parse } from './api';
import ApiMonitor from './pages/ApiMonitor';
import Dashboard from './pages/Dashboard';
import Login from './pages/Login';
import NotificationHistory from './pages/NotificationHistory';
import Push from './pages/Push';
import Settings from './pages/Settings';
import Trips from './pages/Trips';
import Users from './pages/Users';

const ROUTES = [
  { path: 'dashboard', label: 'Dashboard', el: Dashboard },
  { path: 'users', label: 'Users', el: Users },
  { path: 'trips', label: 'Trips', el: Trips },
  { path: 'push', label: 'Send notification', el: Push },
  { path: 'notifications', label: 'Notification history', el: NotificationHistory },
  { path: 'api', label: 'API monitoring', el: ApiMonitor },
  { path: 'settings', label: 'Settings', el: Settings },
];

function useHash() {
  const [hash, setHash] = useState(window.location.hash.replace(/^#\/?/, '') || 'dashboard');
  useEffect(() => {
    const on = () => setHash(window.location.hash.replace(/^#\/?/, '') || 'dashboard');
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return hash;
}

export default function App() {
  const hash = useHash();
  const [admin, setAdmin] = useState<string | null>(null);
  const [checking, setChecking] = useState(true);

  // Re-verify the admin role with the server on every load; a cached session alone is not trusted.
  useEffect(() => {
    (async () => {
      if (Parse.User.current()) {
        try {
          setAdmin((await call<{ displayName: string }>('adminCheck')).displayName);
        } catch {
          await Parse.User.logOut().catch(() => {});
        }
      }
      setChecking(false);
    })();
  }, []);

  if (checking) return <p className="muted center">Checking session…</p>;
  if (!admin) return <Login onAuthed={(n) => { setAdmin(n); window.location.hash = '#/dashboard'; }} />;

  const route = ROUTES.find((r) => r.path === hash) || ROUTES[0];
  const Page = route.el;
  return (
    <div className="shell">
      <nav>
        <div className="brand">✈ TripSmart <span>admin</span></div>
        {ROUTES.map((r) => (
          <a key={r.path} href={`#/${r.path}`} className={r.path === route.path ? 'active' : ''}>{r.label}</a>
        ))}
        <div className="spacer" />
        <div className="muted small">{admin}</div>
        <button className="link" onClick={async () => { await Parse.User.logOut(); setAdmin(null); }}>Sign out</button>
      </nav>
      <main><Page /></main>
    </div>
  );
}
