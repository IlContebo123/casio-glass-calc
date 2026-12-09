import { useSyncExternalStore } from 'react';
import { registerSW } from 'virtual:pwa-register';

let updateReady = false;
let initialized = false;
let triggerSWUpdate: ((reloadPage?: boolean) => Promise<void>) | null = null;
const listeners = new Set<() => void>();

function notify() {
  for (const fn of listeners) fn();
}

export function initPwaUpdates(): void {
  if (initialized || typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
  initialized = true;

  triggerSWUpdate = registerSW({
    immediate: true,
    onNeedReload() {
      updateReady = true;
      notify();
    },
    onNeedRefresh() {
      updateReady = true;
      notify();
    },
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return;
      const checkUpdate = () => {
        if (navigator.onLine) {
          void registration.update().catch(() => {});
        }
      };
      window.setInterval(checkUpdate, 30 * 60 * 1000);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          checkUpdate();
        }
      });
    },
  });
}

export function reloadWithUpdatedPwa(): void {
  updateReady = false;
  notify();
  if (triggerSWUpdate) {
    void triggerSWUpdate(true).finally(() => {
      window.location.reload();
    });
  } else {
    window.location.reload();
  }
}

export function dismissPwaUpdateToast(): void {
  updateReady = false;
  notify();
}

export function usePwaUpdateReady(): boolean {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => updateReady,
    () => false,
  );
}
