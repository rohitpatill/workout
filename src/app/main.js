// App shell: draws the tab bar, decides which screen to show for the current address, and
// keeps signed-out or unapproved users on the sign-in and access screens.
import { ICON } from '../shared/ui.js';
import { mountTimer } from '../shared/timer.js';
import { mountToast } from '../shared/toast.js';
import { dateKey, useAccount } from '../shared/store.js';
import { GATE, gate, initAuth, onAuthChange, openFromDevice, user } from '../features/auth/auth.js';
import { loginView } from '../features/auth/login.view.js';
import { gateView } from '../features/auth/gate.view.js';
import { answersFresh, clearFitnessProfile, loadFitnessProfile, onboardingState, openKeptAnswers } from '../features/onboarding/onboarding.api.js';
import { onboardingView } from '../features/onboarding/onboarding.view.js';
import { activePlanInfo, clearPlans, loadPlans, openKeptPlan, plansFresh, plansState, useBuiltInPlan } from '../features/workout/plans.api.js';
import { hasPlan, setOutsideLoad } from '../features/workout/plan.js';
import { scaledLoad } from '../features/generator/workout-generator.js';
import { saveGeneratedPlan, upgradeGeneratedPlan } from '../features/generator/generate.js';
import { fitnessProfile } from '../features/onboarding/onboarding.api.js';
import { setDefaultFigure } from '../features/viewer3d/figure-setting.js';
import { onDownloaded, startSync, stopSync } from '../shared/sync.js';
import { ROUTES, TABS } from './routes.js';
import { resume } from './resume.js';
import { shareView } from '../features/share/share.view.js';
import { startOffline } from '../shared/install.js';

const app = document.getElementById('app');
app.innerHTML = `<main id="view"></main><div id="dock"></div><nav class="tabs">${TABS.map(
  ([id, href, label]) => `<a href="${href}" data-tab="${id}">${ICON[id]}<span>${label}</span></a>`,
).join('')}</nav>`;
const view = document.getElementById('view');
mountTimer(document.getElementById('dock'));
mountToast(document.getElementById('dock'));

let cleanup = null;
// The user whose logs are being synced in the background, if any.
let syncingFor = null;
let upgradedFor = null;
// While the account is being checked after opening from the device.
let confirming = null;
// The date the current screen was drawn for.
let drawnOn = dateKey();

// A plan built from the profile by older rules is rebuilt once, in the background. It waits
// for the account's full list of plans; custom and original plans are never touched.
function upgradePlan() {
  if (!user() || !plansFresh() || !answersFresh() || upgradedFor === user().id) return;
  upgradedFor = user().id;
  upgradeGeneratedPlan(upgradedFor, fitnessProfile())
    .then((rebuilt) => rebuilt && redraw())
    .catch((err) => console.error('Could not update the plan', err));
}

function route() {
  const [path, qs = ''] = (location.hash.slice(1) || '/').split('?');
  const query = Object.fromEntries(new URLSearchParams(qs));
  cleanup?.();
  cleanup = null;
  drawnOn = dateKey();
  // With accounts switched on, the app itself is reachable only once the user has signed
  // in, accepted the notice and been approved. The database enforces the same rule.
  const state = gate();
  // A shared workout card is public: anyone with the link sees it, signed in or not.
  const shared = path.match(/^\/s\/([\w-]+)$/);
  if (shared) {
    app.classList.add('locked');
    view.innerHTML = '';
    window.scrollTo(0, 0);
    cleanup = shareView(view, shared[1], { signedIn: state === GATE.OPEN }) ?? null;
    return;
  }
  app.classList.toggle('locked', state !== GATE.OPEN);
  if (state !== GATE.OPEN) {
    view.innerHTML = '';
    window.scrollTo(0, 0);
    cleanup = (state === GATE.SIGNED_OUT ? loginView(view) : gateView(view, state)) ?? null;
    return;
  }
  // The plan comes from the account (or is the built-in one when accounts are off).
  if (plansState() === 'off') useBuiltInPlan();
  else if (plansState() === 'unknown') {
    app.classList.add('locked');
    view.innerHTML = '<p class="muted loading">Loading…</p>';
    loadPlans(user().id).finally(route);
    return;
  }
  // Screens that change plans need the account's full list, not just the remembered plan.
  if (confirming && /^\/(plans|profile)/.test(path)) {
    app.classList.add('locked');
    view.innerHTML = '<p class="muted loading">Loading…</p>';
    confirming.finally(route);
    return;
  }
  // The onboarding questions are what a plan gets built from, so they are only required of
  // someone who has no plan yet. Anyone can still fill them in later from the Progress tab.
  const onboarding = onboardingState();
  if (onboarding === 'unknown') {
    app.classList.add('locked');
    view.innerHTML = '<p class="muted loading">Loading…</p>';
    loadFitnessProfile(user().id).finally(route);
    return;
  }
  if (onboarding === 'missing' && !hasPlan()) {
    app.classList.add('locked');
    view.innerHTML = '';
    // Their first plan is built from the answers as soon as they are saved.
    const buildFirstPlan = async (answers) => {
      try {
        await saveGeneratedPlan(user().id, answers, { activate: true });
      } catch (err) {
        console.error('Could not build the first plan', err);
      }
      route();
    };
    cleanup = onboardingView(view, { onDone: buildFirstPlan }) ?? null;
    return;
  }
  setDefaultFigure(fitnessProfile()?.sex);
  // Starting weights for an exercise swapped in for the day, scaled to the person.
  setOutsideLoad(fitnessProfile() ? (exId) => scaledLoad(exId, fitnessProfile()) : null);
  upgradePlan();
  // Logs sync in the background once the person is in; the screens never wait for it.
  if (user() && syncingFor !== user().id) {
    syncingFor = user().id;
    startSync(syncingFor);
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

// Never redraw under someone who is typing, or on a screen holding unsaved work (a plan
// being edited, the profile questions, the sign-in steps).
const busy = () => /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName ?? '') || /^#\/(plans|profile|settings|admin)/.test(location.hash) || app.classList.contains('locked');

// Shows changed data without disturbing the screen: a view that can update itself does
// (cleanup.refresh), any other is drawn again at the same scroll position.
function refresh() {
  if (busy()) return;
  if (cleanup?.refresh) {
    cleanup.refresh();
    return;
  }
  redraw();
}

function redraw() {
  if (busy()) return;
  const y = window.scrollY;
  route();
  window.scrollTo(0, y);
}

// An app left open overnight still shows yesterday, and would save to it. Draw again as soon
// as the date has changed: on coming back to the app, or within a minute while it is open.
function checkDate() {
  if (document.visibilityState === 'visible' && drawnOn !== dateKey() && !busy()) route();
}

// Start-up: restore the session (if accounts are on), point storage at that account's
// data, then draw. Signing in or out later repeats the last two steps.
async function start() {
  const y = resume();
  // Someone who has used the app on this device sees it at once, from what is kept here;
  // the account is then checked with the server in the background.
  const quick = openFromDevice() && openKeptPlan(user().id) && openKeptAnswers(user().id);
  if (quick) {
    useAccount(user().id);
    listen();
    const id = user().id;
    confirming = confirmAccount(id).catch((err) => console.error('Could not check the account', err)).finally(() => (confirming = null));
    route();
    window.scrollTo(0, y);
    return;
  }
  clearPlans();
  await initAuth();
  if (!user()) clearFitnessProfile();
  useAccount(user()?.id ?? null);
  listen();
  route();
  window.scrollTo(0, y);
}

// After opening from the device: has anything changed on the server since? The screen is
// only touched if it has. With no signal, everything simply stays as it is.
async function confirmAccount(id) {
  await initAuth();
  if (user()?.id !== id || gate() !== GATE.OPEN) {
    leave();
    return;
  }
  const seen = () => JSON.stringify([activePlanInfo()?.id, activePlanInfo()?.updated_at, fitnessProfile()]);
  const before = seen();
  await Promise.all([loadPlans(id), loadFitnessProfile(id)]);
  if (user()?.id !== id) return;
  if (seen() !== before) redraw();
  upgradePlan();
}

// The account on screen is no longer the one signed in, or no longer has access.
function leave() {
  useAccount(user()?.id ?? null);
  clearPlans();
  upgradedFor = null;
  if (!user()) clearFitnessProfile();
  if (user()?.id !== syncingFor) {
    syncingFor = null;
    stopSync();
  }
  // A shared card stays on screen whoever is signed in.
  if (location.hash.startsWith('#/s/')) route();
  else if (location.hash && location.hash !== '#/') location.hash = '#/';
  else route();
}

function listen() {
  onAuthChange(leave);
  // When another device's changes arrive, show them, unless the person is typing.
  onDownloaded(refresh);
  window.addEventListener('hashchange', route);
  document.addEventListener('visibilitychange', checkDate);
  window.addEventListener('pageshow', checkDate);
  setInterval(checkDate, 60000);
}
start();
startOffline();
