// Settings (#/settings): the account, the profile answers, installing the app, workout
// sound and screen, the 3D figure, and backup. Reached from the gear on Today and Progress.
import { FIGURE_CHOICES, chooseFigure, figureChoice } from '../viewer3d/figure-setting.js';
import { onSyncStatus, syncNow, syncStatus } from '../../shared/sync.js';
import { dateKey, exportData, importData } from '../../shared/store.js';
import { pref, setPref } from '../../shared/prefs.js';
import { install, installState, onInstallChange } from '../../shared/install.js';
import { ICON, esc } from '../../shared/ui.js';
import { activePlanInfo } from '../workout/plans.api.js';
import { hasPlan, weeklyStretches } from '../workout/plan.js';
import { setWeeklyStretches } from '../generator/generate.js';
import { fitnessProfile } from '../onboarding/onboarding.api.js';
import { NAME_MAX, authEnabled,  currentProfile, displayName, isAdmin, setDisplayName, signOut, user } from '../auth/auth.js';

// One line describing where the person's logs are, for the Backup card.
function syncLine() {
  const { state, pending, lastSynced, error } = syncStatus();
  const waiting = pending ? `${pending} change${pending === 1 ? '' : 's'} waiting to upload` : '';
  if (state === 'off') return 'Your data is stored only in this browser on this device. Export a backup now and then.';
  if (state === 'offline') return `No connection. Everything is saved on this device${waiting ? ` (${waiting})` : ''} and will upload when you are back online.`;
  if (state === 'error') return `Could not reach your account just now${waiting ? ` (${waiting})` : ''}. It will try again. ${error}`;
  if (state === 'syncing') return 'Syncing with your account…';
  if (waiting) return `${waiting[0].toUpperCase()}${waiting.slice(1)}.`;
  return `Saved to your account${lastSynced ? `, last synced at ${lastSynced.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}` : ''}. It follows you to any device you sign in on.`;
}

const INSTALL = {
  installed: ['Installed on this device', 'You are using the installed app. It opens without a connection, and what you log is uploaded when you are back online.', ''],
  ready: ['Add Forge to your home screen', 'It then opens full screen like any other app, and works in the gym without a signal.', '<button class="btn" data-a="install">Install app</button>'],
  ios: ['Add Forge to your home screen', 'In Safari, tap the Share button, then “Add to Home Screen”. It then opens full screen like any other app, and works without a signal.', ''],
  manual: ['Add Forge to your home screen', 'Open your browser’s menu and choose “Install app” or “Add to Home screen”. It then opens full screen like any other app, and works without a signal.', ''],
};

const toggle = (name, title, text) => `
  <div class="row setting"><span class="grow"><b>${title}</b><span class="small muted">${text}</span></span>
    <button class="switch" role="switch" data-pref="${name}" aria-checked="${!!pref(name)}" aria-label="${title}"><i></i></button></div>`;

export function settingsView(root) {
  let message = '';
  let nameMessage = '';
  let stretchMessage = '';
  let changing = false;
  const paint = () => {
    const [installTitle, installText, installButton] = INSTALL[installState()];
    const me = authEnabled ? currentProfile() : null;
    root.innerHTML = `
      <header class="top with-back"><button class="back" data-a="back" aria-label="Back">${ICON.back}</button><div><div class="eyebrow">This device and your account</div><h1>Settings</h1></div></header>
      ${
        me
          ? `<div class="card"><h3>Account</h3><div class="row account">
              ${me.avatar_url ? `<img src="${esc(me.avatar_url)}" alt="" width="44" height="44" referrerpolicy="no-referrer" />` : ''}
              <span class="grow"><b>${esc(displayName() || 'Signed in')}</b><span class="small muted">${esc(me.email ?? '')}</span></span>
              <button class="btn ghost" data-a="signout">Sign out</button></div>
              <form id="nameform" class="nameform">
                <label for="display-name">Your name in the app</label>
                <div class="row gap"><input id="display-name" name="name" type="text" maxlength="${NAME_MAX}" autocomplete="nickname" value="${esc(me.display_name ?? '')}" placeholder="${esc(me.full_name ?? 'Your name')}" /><button class="btn" type="submit">Save</button></div>
                <p class="small muted" id="name-msg" role="status">${esc(nameMessage || 'Shown on workout cards you share. Leave it empty to use the name from your Google account.')}</p>
              </form>
              ${isAdmin() ? '<a class="btn ghost wide" href="#/admin">Manage people and access</a>' : ''}</div>`
          : ''
      }
      ${authEnabled ? `<a class="card link" href="#/profile"><div class="row"><div><h3>Your profile</h3><p class="small muted">Goal, schedule, equipment, injuries and food. Change your answers any time.</p></div>${ICON.chev}</div></a>` : ''}
      ${
        // Only for a plan built from the profile. Custom and original plans are the person's own.
        hasPlan() && activePlanInfo()?.source === 'generated' && fitnessProfile()
          ? `<div class="card"><h3>Your plan</h3>
              <div class="row setting"><span class="grow"><b>New stretches every week</b><span class="small muted">Changes only the cool-down stretches of your plan, chosen for your injuries and level. Your exercises, sets and weights stay exactly the same.</span></span>
                <button class="switch" role="switch" data-a="stretches" aria-checked="${weeklyStretches()}" aria-label="New stretches every week" ${changing ? 'disabled' : ''}><i></i></button></div>
              ${stretchMessage ? `<p class="small" role="status">${esc(stretchMessage)}</p>` : ''}</div>`
          : ''
      }
      <div class="card"><h3>${installTitle}</h3><p class="small muted">${installText}</p>${installButton}</div>
      <div class="card">
        <h3>During a workout</h3>
        ${toggle('sound', 'Sound when rest ends', 'Three short beeps. Your phone’s volume and silent switch still apply.')}
        ${toggle('awake', 'Keep the screen on', 'While an exercise is open, so the demo and timer stay visible.')}
      </div>
      <div class="card">
        <h3>3D figure</h3>
        <p class="small muted">Which body the exercise demos use.</p>
        <div class="chips">${FIGURE_CHOICES.map(([kind, text]) => `<button class="chip ${figureChoice() === kind ? 'on' : ''}" data-figure="${kind}" aria-pressed="${figureChoice() === kind}">${text}</button>`).join('')}</div>
      </div>
      <div class="card">
        <h3>Backup</h3>
        <p class="small muted" id="sync-line">${esc(syncLine())}</p>
        <div class="row gap">${syncStatus().state === 'off' ? '' : '<button class="btn ghost" data-a="sync">Sync now</button>'}<button class="btn ghost" data-a="export">Export</button><label class="btn ghost">Import<input type="file" accept="application/json,.json" hidden /></label></div>
        ${message ? `<p class="small">${esc(message)}</p>` : ''}
      </div>
      <a class="card link" href="#/notice"><div class="row"><div><h3>About this plan</h3><p class="small muted">Made with AI, not medical advice. Read the full notice.</p></div>${ICON.chev}</div></a>`;
  };
  const repaint = () => {
    const y = window.scrollY;
    paint();
    window.scrollTo(0, y);
  };

  const changeStretches = async () => {
    const on = !weeklyStretches();
    changing = true;
    repaint();
    try {
      await setWeeklyStretches(user().id, on);
      stretchMessage = on ? 'Done. This week’s stretches are in your workouts now.' : 'Done. Your plan is back to its own stretches.';
    } catch (err) {
      stretchMessage = navigator.onLine ? `Could not change it: ${err.message}` : 'No connection. Try again when you are back online.';
    }
    changing = false;
    if (!closed) repaint();
  };
  let closed = false;

  root.onclick = (e) => {
    const figure = e.target.closest('[data-figure]');
    if (figure) {
      chooseFigure(figure.dataset.figure);
      repaint();
      return;
    }
    const sw = e.target.closest('[data-pref]');
    if (sw) {
      setPref(sw.dataset.pref, !pref(sw.dataset.pref));
      repaint();
      return;
    }
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (a === 'back') history.length > 1 ? history.back() : (location.hash = '#/progress');
    else if (a === 'install') install();
    else if (a === 'sync') syncNow();
    else if (a === 'stretches') changeStretches();
    else if (a === 'signout') signOut();
    else if (a === 'export') {
      const url = URL.createObjectURL(new Blob([exportData()], { type: 'application/json' }));
      const link = Object.assign(document.createElement('a'), { href: url, download: `gym-backup-${dateKey()}.json` });
      link.click();
      URL.revokeObjectURL(url);
    }
  };
  root.onsubmit = async (e) => {
    e.preventDefault();
    if (e.target.id !== 'nameform') return;
    const button = e.target.querySelector('button');
    button.disabled = true;
    try {
      await setDisplayName(new FormData(e.target).get('name'));
      nameMessage = 'Saved.';
    } catch (err) {
      nameMessage = navigator.onLine ? `Could not save: ${err.message}` : 'No connection. Try again when you are back online.';
    }
    repaint();
  };
  root.onchange = async (e) => {
    const file = e.target.matches('input[type=file]') && e.target.files[0];
    if (!file) return;
    if (!confirm('Importing replaces all data currently in this app. Continue?')) return;
    try {
      importData(await file.text());
      message = 'Backup imported.';
    } catch (err) {
      message = `Import failed: ${err.message}`;
    }
    repaint();
  };
  paint();
  const stopSync = onSyncStatus(() => {
    const line = root.querySelector('#sync-line');
    if (line) line.textContent = syncLine();
  });
  const stopInstall = onInstallChange(repaint);
  return () => {
    closed = true;
    stopSync();
    stopInstall();
    root.onclick = root.onchange = root.onsubmit = null;
  };
}
