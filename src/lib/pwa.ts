import { useEffect, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';

let offlineReady = false;
let needRefresh = false;
let updateSW: ((reload?: boolean) => Promise<void>) | undefined;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function initPwa() {
  if (!('serviceWorker' in navigator) || import.meta.env.DEV) return;
  updateSW = registerSW({
    immediate: true,
    onOfflineReady() { offlineReady = true; emit(); },
    onNeedRefresh() { needRefresh = true; emit(); },
    onRegisteredSW(_url, reg) {
      // Already installed from a previous visit: we're offline-ready if a SW is active.
      if (reg?.active) { offlineReady = true; emit(); }
    },
  });
  navigator.serviceWorker.ready.then(() => { offlineReady = true; emit(); }).catch(() => {});
}

export function usePwaStatus() {
  const [, force] = useState(0);
  useEffect(() => {
    const l = () => force((n) => n + 1);
    listeners.add(l);
    return () => { listeners.delete(l); };
  }, []);
  return { offlineReady, needRefresh, update: () => updateSW?.(true) };
}

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let deferred: BeforeInstallPromptEvent | null = null;
const installListeners = new Set<() => void>();
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e as BeforeInstallPromptEvent;
    installListeners.forEach((l) => l());
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    installListeners.forEach((l) => l());
  });
}

export function useInstallPrompt() {
  const [, force] = useState(0);
  useEffect(() => {
    const l = () => force((n) => n + 1);
    installListeners.add(l);
    return () => { installListeners.delete(l); };
  }, []);
  return deferred
    ? async () => {
        const d = deferred!;
        await d.prompt();
        await d.userChoice;
        deferred = null;
        installListeners.forEach((l) => l());
      }
    : null;
}
