/**
 * The ONLY persistent state: theme, favorite tool slugs, recent tool slugs.
 * File names and contents are never stored.
 */
import { useSyncExternalStore } from 'react';

const KEYS = { favorites: 'mytools:favorites', recents: 'mytools:recents', theme: 'mytools:theme' } as const;
const listeners = new Set<() => void>();
const cache = new Map<string, string[]>();

function read(key: string): string[] {
  if (cache.has(key)) return cache.get(key)!;
  let v: string[] = [];
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || '[]');
    if (Array.isArray(parsed)) v = parsed.filter((x) => typeof x === 'string');
  } catch { /* ignore */ }
  cache.set(key, v);
  return v;
}

function write(key: string, v: string[]) {
  cache.set(key, v);
  try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* private mode */ }
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

export function useFavorites() {
  const favs = useSyncExternalStore(subscribe, () => read(KEYS.favorites), () => []);
  const toggle = (slug: string) => write(KEYS.favorites, favs.includes(slug) ? favs.filter((s) => s !== slug) : [slug, ...favs]);
  return { favorites: favs, isFavorite: (slug: string) => favs.includes(slug), toggle };
}

export function useRecents() {
  return useSyncExternalStore(subscribe, () => read(KEYS.recents), () => []);
}

export function addRecent(slug: string) {
  write(KEYS.recents, [slug, ...read(KEYS.recents).filter((s) => s !== slug)].slice(0, 12));
}

export function clearRecents() { write(KEYS.recents, []); }

export type Theme = 'light' | 'dark';
export function getTheme(): Theme {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}
export function setTheme(t: Theme) {
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem(KEYS.theme, t); } catch { /* ignore */ }
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'dark' ? '#0f1420' : '#ffffff');
}
