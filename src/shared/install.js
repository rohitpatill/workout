// Adding the app to the phone's home screen, and working without a connection.
// The offline copy is kept by public service worker sw.js, which the build writes
// (see vite.config.js); it is only switched on in the built app, never in development.
let offer = null;
const listeners = new Set();
const changed = () => listeners.forEach((fn) => fn());

// Android and desktop Chrome hand over an install offer; keep it for the Settings button.
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  offer = e;
  changed();
});
window.addEventListener('appinstalled', () => {
  offer = null;
  changed();
});

export const onInstallChange = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

/** 'installed' | 'ready' (a button can install it) | 'ios' (manual steps) | 'manual' */
export function installState() {
  if (window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true) return 'installed';
  if (offer) return 'ready';
  return /iphone|ipad|ipod/i.test(navigator.userAgent) ? 'ios' : 'manual';
}

export async function install() {
  if (!offer) return;
  offer.prompt();
  await offer.userChoice.catch(() => {});
  offer = null;
  changed();
}

export function startOffline() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  const register = () =>
    navigator.serviceWorker
      .register('/sw.js')
      .then((reg) => {
        // An installed app can stay open for days: look for a new version on coming back to
        // it, at most once an hour. It is used the next time the app is opened.
        let checked = Date.now();
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState !== 'visible' || Date.now() - checked < 3600000) return;
          checked = Date.now();
          reg.update().catch(() => {});
        });
      })
      .catch(() => {});
  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register);
}
