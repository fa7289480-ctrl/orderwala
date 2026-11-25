import { registerSW } from 'virtual:pwa-register';

let initialized = false;

export function initServiceWorker(): void {
  if (initialized || typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return;
  }
  initialized = true;

  let registrationRef: ServiceWorkerRegistration | undefined;

  const updateSW = registerSW({
    immediate: true,
    onRegisteredSW(_swUrl, registration) {
      registrationRef = registration;
      if (registration?.waiting) {
        registration.waiting.postMessage({ type: 'SKIP_WAITING' });
      }
    },
    onNeedRefresh() {
      void updateSW(true);
    },
    onRegisterError(error) {
      console.warn('Service worker registration skipped:', error);
    },
  });

  window.addEventListener('online', () => {
    void registrationRef?.update().catch(() => {});
  });
}
