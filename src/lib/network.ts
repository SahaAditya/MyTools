/**
 * Network activity monitor backed by a PerformanceObserver on "resource" entries.
 * Every HTTP(S) request the page makes (scripts, fetch, XHR, beacons, images,
 * worker scripts) produces an entry, including ones served from the Service
 * Worker cache. Nothing is ever sent anywhere: this only reads timings locally.
 */
export interface NetEntry {
  url: string;
  type: string;
  start: number;
  size: number;
  cached: boolean;
}

const entries: NetEntry[] = [];
const listeners = new Set<() => void>();
let started = false;

function push(list: PerformanceEntryList) {
  let changed = false;
  for (const e of list as PerformanceResourceTiming[]) {
    if (!/^https?:/.test(e.name)) continue;
    entries.push({
      url: e.name,
      type: e.initiatorType,
      start: e.startTime,
      size: e.transferSize ?? 0,
      cached: (e.transferSize ?? 0) === 0,
    });
    changed = true;
  }
  if (changed) listeners.forEach((l) => l());
}

let observer: PerformanceObserver | undefined;

export function startNetworkMonitor() {
  if (started || typeof PerformanceObserver === 'undefined') return;
  started = true;
  try { performance.setResourceTimingBufferSize?.(2000); } catch { /* ignore */ }
  observer = new PerformanceObserver((list) => push(list.getEntries()));
  observer.observe({ type: 'resource', buffered: true });
}

export const getEntries = () => entries;

export function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

/** Flush pending observer records, then count requests that started at or after `since`. */
export async function countRequestsSince(since: number): Promise<{ count: number; urls: string[] }> {
  await new Promise((r) => setTimeout(r, 60));
  if (observer) push(observer.takeRecords());
  const hits = entries.filter((e) => e.start >= since);
  return { count: hits.length, urls: hits.map((e) => e.url) };
}

export const now = () => performance.now();
