// Background sync between the local store and the signed-in user's account.
//
// The device is the source of truth while it has unsent changes; the server is otherwise.
//   upload    records changed here go up as whole rows (one row per day).
//   download  rows the server changed since this device last looked come down. A day with
//             an unsent local change is merged with the server's copy (mergeRecords in
//             store.js), so work logged on two devices is kept from both. A measurement
//             with an unsent change is skipped and replaces the server's.
// Sync runs at sign-in, shortly after every local change, when the connection returns and
// when the app comes back to the foreground. Nothing here blocks the screens.
//
// To sync a new kind of record: keep it in store.js with its own dirty list, then add one
// upload block and one download block below.
import { cloud, cloudEnabled } from './cloud.js';
import { applyDownloaded, markUploaded, onLocalChange, pendingChanges, pendingCount, syncCursors } from './store.js';

const UPLOAD_DELAY = 1500; // ms after the last change, so a burst of taps is one upload

let userId = null;
let running = null;
let timer = null;
let again = false;
const status = { state: cloudEnabled ? 'idle' : 'off', lastSynced: null, error: '' };
const listeners = new Set();
const remoteListeners = new Set();

/** { state: 'off' | 'idle' | 'syncing' | 'offline' | 'error', lastSynced, error, pending } */
export const syncStatus = () => ({ ...status, pending: pendingCount() });
export const onSyncStatus = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
/** Called when a download changed something stored here, so screens can redraw. */
export const onDownloaded = (fn) => remoteListeners.add(fn);

function setStatus(state, error = '') {
  status.state = state;
  status.error = error;
  listeners.forEach((fn) => fn());
}

async function download() {
  const cursors = syncCursors();
  const since = (query, cursor) => (cursor ? query.gt('updated_at', cursor) : query);
  const [days, body] = await Promise.all([
    since(cloud.from('day_logs').select('day, data, updated_at').eq('user_id', userId).order('updated_at'), cursors.days),
    since(cloud.from('body_logs').select('day, weight_kg, waist_cm, deleted, updated_at').eq('user_id', userId).order('updated_at'), cursors.body),
  ]);
  if (days.error || body.error) throw new Error((days.error ?? body.error).message);
  return applyDownloaded({ days: days.data, body: body.data });
}

async function upload() {
  const pending = pendingChanges();
  if (pending.days.length) {
    const { error } = await cloud.from('day_logs').upsert(pending.days.map((d) => ({ user_id: userId, day: d.date, data: d.data })));
    if (error) throw new Error(error.message);
  }
  if (pending.body.length) {
    const rows = pending.body.map((b) => ({ user_id: userId, day: b.date, weight_kg: b.w, waist_cm: b.waist, deleted: b.deleted }));
    const { error } = await cloud.from('body_logs').upsert(rows);
    if (error) throw new Error(error.message);
  }
  markUploaded(pending);
}

/** Runs one full pass. Calls made while a pass is running are folded into one more pass. */
export function syncNow() {
  if (!cloudEnabled || !userId) return Promise.resolve();
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    const forUser = userId;
    try {
      if (!navigator.onLine) return setStatus('offline');
      setStatus('syncing');
      const changed = await download();
      await upload();
      if (userId !== forUser) return;
      status.lastSynced = new Date();
      setStatus('idle');
      if (changed) remoteListeners.forEach((fn) => fn());
    } catch (err) {
      setStatus(navigator.onLine ? 'error' : 'offline', err.message);
    } finally {
      running = null;
      if (again) {
        again = false;
        syncNow();
      }
    }
  })();
  return running;
}

/** Starts syncing for a signed-in, approved user. Resolves after the first pass. */
export function startSync(id) {
  userId = id;
  return syncNow();
}

export function stopSync() {
  userId = null;
  clearTimeout(timer);
  status.lastSynced = null;
  setStatus(cloudEnabled ? 'idle' : 'off');
}

if (cloudEnabled) {
  onLocalChange(() => {
    listeners.forEach((fn) => fn());
    clearTimeout(timer);
    timer = setTimeout(syncNow, UPLOAD_DELAY);
  });
  window.addEventListener('online', syncNow);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') syncNow();
  });
}
