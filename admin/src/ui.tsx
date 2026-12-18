import { useCallback, useEffect, useState, type ReactNode } from 'react';

export function useLoad<T>(fn: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await fn());
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => {
    load();
  }, [load]);
  return { data, error, loading, reload: load, setData };
}

export function Page({ title, actions, children }: { title: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <section>
      <header className="page-head">
        <h1>{title}</h1>
        <div className="actions">{actions}</div>
      </header>
      {children}
    </section>
  );
}

export function State({ loading, error, onRetry, empty, children }: { loading: boolean; error: string | null; onRetry?: () => void; empty?: boolean; children: ReactNode }) {
  if (loading) return <p className="muted">Loading…</p>;
  if (error)
    return (
      <div className="alert error">
        {error} {onRetry && <button className="link" onClick={onRetry}>Retry</button>}
      </div>
    );
  if (empty) return <p className="muted">Nothing to show.</p>;
  return <>{children}</>;
}

export function Badge({ children, tone = 'info' }: { children: ReactNode; tone?: 'info' | 'ok' | 'warn' | 'bad' }) {
  return <span className={`badge ${tone}`}>{children}</span>;
}

export function statusTone(s: string): 'info' | 'ok' | 'warn' | 'bad' {
  if (s === 'delivered' || s === 'sent') return 'ok';
  if (s === 'failed') return 'bad';
  if (s === 'opted_out' || s === 'no_devices' || s === 'pending') return 'warn';
  return 'info';
}
