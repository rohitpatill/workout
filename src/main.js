import { ICON } from './ui.js';
import { mountTimer } from './timer.js';
import { todayView } from './views/today.js';
import { planView, dayView } from './views/workout.js';
import { exerciseView } from './views/exercise.js';
import { dietView } from './views/diet.js';
import { progressView } from './views/progress.js';
import { debugView } from './views/debug.js';
import { loginView } from './views/login.js';
import { gateView, noticeView } from './views/gate.js';
import { adminView } from './views/admin.js';
import { GATE, gate, initAuth, onAuthChange, user } from './auth.js';
import { useAccount } from './store.js';

// Hash routes. To add a screen: write a view (root, params, query) => optional cleanup fn,
// and register it here.
const ROUTES = [
  [/^\/$/, todayView, 'today'],
  [/^\/plan$/, planView, 'workout'],
  [/^\/day\/([\w-]+)$/, dayView, 'workout'],
  [/^\/ex\/([\w-]+)$/, exerciseView, 'workout'],
  [/^\/diet$/, dietView, 'diet'],
  [/^\/progress$/, progressView, 'progress'],
  [/^\/debug$/, debugView, ''],
  [/^\/admin$/, adminView, 'progress'],
  [/^\/notice$/, noticeView, 'progress'],
];

const TABS = [
  ['today', '#/', 'Today'],
  ['workout', '#/plan', 'Workout'],
  ['diet', '#/diet', 'Diet'],
  ['progress', '#/progress', 'Progress'],
];

const app = document.getElementById('app');
app.innerHTML = `<main id="view"></main><div id="dock"></div><nav class="tabs">${TABS.map(
  ([id, href, label]) => `<a href="${href}" data-tab="${id}">${ICON[id]}<span>${label}</span></a>`,
).join('')}</nav>`;
const view = document.getElementById('view');
mountTimer(document.getElementById('dock'));

let cleanup = null;

function route() {
  const [path, qs = ''] = (location.hash.slice(1) || '/').split('?');
  const query = Object.fromEntries(new URLSearchParams(qs));
  cleanup?.();
  cleanup = null;
  // With accounts switched on, the app itself is reachable only once the user has signed
  // in, accepted the notice and been approved. The database enforces the same rule.
  const state = gate();
  app.classList.toggle('locked', state !== GATE.OPEN);
  if (state !== GATE.OPEN) {
    view.innerHTML = '';
    window.scrollTo(0, 0);
    cleanup = (state === GATE.SIGNED_OUT ? loginView(view) : gateView(view, state)) ?? null;
    return;
  }
  for (const [re, fn, tab] of ROUTES) {
    const m = path.match(re);
    if (!m) continue;
    view.innerHTML = '';
    window.scrollTo(0, 0);
    cleanup = fn(view, m.slice(1), query) ?? null;
    app.querySelectorAll('.tabs a').forEach((a) => a.classList.toggle('on', a.dataset.tab === tab));
    return;
  }
  location.hash = '#/';
}

// Start-up: restore the session (if accounts are on), point storage at that account's
// data, then draw. Signing in or out later repeats the last two steps.
async function start() {
  await initAuth();
  useAccount(user()?.id ?? null);
  onAuthChange(() => {
    useAccount(user()?.id ?? null);
    if (location.hash && location.hash !== '#/') location.hash = '#/';
    else route();
  });
  window.addEventListener('hashchange', route);
  route();
}
start();
