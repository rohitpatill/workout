// Phones close apps in the background to free memory, without any warning. Where the person
// was is noted whenever the app is hidden, so opening it again soon after returns them to
// the same screen and scroll position instead of starting over.
const KEY = 'forge.resume';
const KEEP_MS = 30 * 60 * 1000;
// Only screens someone would be in the middle of; never one that holds a form.
const RESUMABLE = /^#\/(ex|day|plan|diet|progress|stats|recap)(\/|\?|$)/;

function note() {
  try {
    localStorage.setItem(KEY, JSON.stringify({ hash: location.hash, y: Math.round(window.scrollY), at: Date.now() }));
  } catch {
    /* storage unavailable */
  }
}

/** Call once at start-up, before the first screen. Returns the scroll position to go back to. */
export function resume() {
  let last = null;
  try {
    last = JSON.parse(localStorage.getItem(KEY) ?? 'null');
  } catch {
    /* unreadable: start normally */
  }
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && note());
  window.addEventListener('pagehide', note);
  if (!last || Date.now() - last.at > KEEP_MS) return 0;
  const here = location.hash;
  // An installed app always restarts at its front page; a browser tab keeps its address.
  if ((!here || here === '#/') && here !== last.hash && RESUMABLE.test(last.hash)) history.replaceState(null, '', location.pathname + location.search + last.hash);
  return location.hash === last.hash ? last.y : 0;
}
