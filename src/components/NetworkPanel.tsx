import { useEffect, useState, useSyncExternalStore } from 'react';
import { getEntries, subscribe } from '../lib/network';

let snapshot = 0;
const sub = (fn: () => void) => subscribe(() => { snapshot++; fn(); });

export function useNetworkCount() {
  useSyncExternalStore(sub, () => snapshot);
  return getEntries().length;
}

export function NetworkPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  useSyncExternalStore(sub, () => snapshot);
  const entries = getEntries();
  const [origin] = useState(() => location.origin);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  const external = entries.filter((e) => !e.url.startsWith(origin));
  return (
    <div className="drawer" role="dialog" aria-label="Network activity">
      <div className="drawer-head">
        <strong>Network activity</strong>
        <button className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Close">✕</button>
      </div>
      <p className="small muted">
        Every request this page has made, observed with the browser’s Resource Timing API. You should only see the app’s own
        files (HTML, JS, CSS, icons) — loaded when a page or tool opens, usually from the offline cache — and never a request
        carrying your files. Third-party requests: <strong className={external.length ? 'bad' : 'good'}>{external.length}</strong>.
      </p>
      <ol className="net-list">
        {entries.slice().reverse().map((e, i) => (
          <li key={i} className={e.url.startsWith(origin) ? '' : 'bad'}>
            <span className="tag">{e.type}</span>
            <span className="url" title={e.url}>{e.url.replace(origin, '')}</span>
            <span className="muted small">{e.cached ? 'cache' : `${Math.round(e.size / 1024)} KB`}</span>
          </li>
        ))}
      </ol>
      <p className="small muted">Tip: for an independent check, open DevTools → Network, clear it, and run a conversion.</p>
    </div>
  );
}
