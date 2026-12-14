// Keeps the phone's screen on while a workout screen is open, so the demo and the rest
// timer stay visible between sets. Browsers without the feature simply do nothing.
import { pref } from './prefs.js';

let lock = null;
let wanted = false;

async function acquire() {
  if (!wanted || lock || !pref('awake') || document.visibilityState !== 'visible') return;
  try {
    lock = await navigator.wakeLock?.request('screen');
    lock?.addEventListener('release', () => (lock = null));
  } catch {
    /* refused (for example on low battery): the screen dims as usual */
  }
}

// The browser drops the lock whenever the page is hidden; take it again on return.
document.addEventListener('visibilitychange', acquire);

export function keepAwake(on) {
  wanted = on;
  if (on) acquire();
  else {
    lock?.release().catch(() => {});
    lock = null;
  }
}
