// The local data layer: everything a person records, kept in localStorage on the device.
// The app always reads and writes here first, so it works with no connection. When
// accounts are on, shared/sync.js copies changes to and from the server in the background.
//
// Stored shape:
//   days: { 'YYYY-MM-DD': { sets: { exId: [{ w, r, done }] }, warm: { exId: [...] }, meals: {}, supp: {}, water: 0 } }
//         warm holds the warm-up, kept apart so it never ticks off the workout itself
//   body: [{ d: 'YYYY-MM-DD', w: kg, waist: cm }]
//   meta: what sync needs to know (see below). Never exported in backups.
//
// Signed-out (or accounts switched off) uses the original key; each account gets its own.
const LOCAL_KEY = 'gym.v1';
const OWNER_KEY = 'gym.v1.owner';
let KEY = LOCAL_KEY;

// meta.dirtyDays / meta.dirtyBody: records changed on this device and not yet uploaded,
// as { date: revision }. The revision goes up on every change, so an upload that was
// already under way cannot mark a newer change as done. meta.deletedBody: measurement
// dates deleted here. meta.baseDays: for a changed day, how it was when this device and the
// server last agreed (null: there was nothing), so changes made on two devices can be told
// apart and both kept. meta.cursor*: the server time of the last row downloaded.
const emptyMeta = () => ({ dirtyDays: {}, baseDays: {}, dirtyBody: {}, deletedBody: {}, cursorDays: '', cursorBody: '' });

function load() {
  let raw = {};
  try {
    raw = JSON.parse(localStorage.getItem(KEY) || '{}');
  } catch {
    /* unreadable: start empty */
  }
  const next = { days: raw.days ?? {}, body: raw.body ?? [], meta: { ...emptyMeta(), ...(raw.meta ?? {}) } };
  // Data recorded before sync existed has never been uploaded.
  if (!raw.meta) markAllDirty(next);
  return next;
}

function markAllDirty(target) {
  for (const date of Object.keys(target.days)) target.meta.dirtyDays[date] = 1;
  for (const entry of target.body) target.meta.dirtyBody[entry.d] = 1;
}

const copy = (v) => (v === undefined ? null : JSON.parse(JSON.stringify(v)));

let state = load();
const listeners = new Set();
/** Called after every local change that needs uploading. */
export const onLocalChange = (fn) => listeners.add(fn);

function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* storage unavailable: the app still works for this visit */
  }
}

// Switch to an account's data. The first account to sign in on a device inherits the data
// recorded there before accounts existed; the original copy is left in place.
export function useAccount(userId) {
  KEY = userId ? `${LOCAL_KEY}.${userId}` : LOCAL_KEY;
  try {
    const legacy = localStorage.getItem(LOCAL_KEY);
    if (userId && legacy && !localStorage.getItem(KEY) && !localStorage.getItem(OWNER_KEY)) {
      const inherited = JSON.parse(legacy);
      delete inherited.meta; // so it is all treated as not yet uploaded
      localStorage.setItem(KEY, JSON.stringify(inherited));
      localStorage.setItem(OWNER_KEY, userId);
    }
  } catch {
    /* storage unavailable */
  }
  state = load();
}

/** Saves after a change made through dayLog(). */
export function save() {
  persist();
  listeners.forEach((fn) => fn());
}

export const dateKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** The day's record, for writing. Follow the change with save(). Use peekDay() to read. */
export function dayLog(date = dateKey()) {
  if (!state.meta.dirtyDays[date]) state.meta.baseDays[date] = copy(state.days[date]);
  const log = (state.days[date] ??= {});
  log.sets ??= {};
  log.meals ??= {};
  log.supp ??= {};
  log.water ??= 0;
  state.meta.dirtyDays[date] = (state.meta.dirtyDays[date] ?? 0) + 1;
  return log;
}

export const peekDay = (date) => state.days[date];
/** Every day's record, for reading only (stats). */
export const allDays = () => state.days;

// The most recent earlier sessions of an exercise that have at least one completed set,
// newest first. A warm-up was kept with the workout before it had a place of its own.
export function lastSessions(exId, before = dateKey(), count = 1, { warm = false } = {}) {
  const found = [];
  const dates = Object.keys(state.days)
    .filter((d) => d < before)
    .sort()
    .reverse();
  for (const d of dates) {
    const sets = ((warm && state.days[d].warm?.[exId]) || state.days[d].sets?.[exId])?.filter((s) => s.done);
    if (sets?.length && found.push({ date: d, sets }) >= count) break;
  }
  return found;
}
export const lastSets = (exId, before, opts) => lastSessions(exId, before, 1, opts)[0] ?? null;

export const doneCount = (date, exId, { warm = false } = {}) => state.days[date]?.[warm ? 'warm' : 'sets']?.[exId]?.filter((s) => s.done).length ?? 0;

export const body = () => state.body.slice().sort((a, b) => (a.d < b.d ? -1 : 1));

export function addBody(entry) {
  state.body = state.body.filter((e) => e.d !== entry.d);
  state.body.push(entry);
  delete state.meta.deletedBody[entry.d];
  state.meta.dirtyBody[entry.d] = (state.meta.dirtyBody[entry.d] ?? 0) + 1;
  save();
}

export function removeBody(d) {
  state.body = state.body.filter((e) => e.d !== d);
  state.meta.deletedBody[d] = true;
  state.meta.dirtyBody[d] = (state.meta.dirtyBody[d] ?? 0) + 1;
  save();
}

export function trainedDates() {
  return Object.keys(state.days)
    .filter((d) => Object.values(state.days[d].sets ?? {}).some((sets) => sets.some((s) => s.done)))
    .sort();
}

export const exportData = () => JSON.stringify({ days: state.days, body: state.body }, null, 2);

export function importData(json) {
  const data = JSON.parse(json);
  if (typeof data !== 'object' || !data || typeof data.days !== 'object' || !data.days) throw new Error('Not a backup file from this app');
  const meta = { ...emptyMeta(), cursorDays: state.meta.cursorDays, cursorBody: state.meta.cursorBody };
  // Measurements that existed before the import and are not in the backup count as deleted.
  const kept = new Set((Array.isArray(data.body) ? data.body : []).map((e) => e.d));
  for (const e of state.body) if (!kept.has(e.d)) meta.deletedBody[e.d] = true;
  state = { days: data.days, body: Array.isArray(data.body) ? data.body : [], meta };
  markAllDirty(state);
  for (const d of Object.keys(meta.deletedBody)) meta.dirtyBody[d] = 1;
  save();
}

// ---------- for shared/sync.js ----------

/** Everything changed here and not yet uploaded, with the revision each was read at. */
export function pendingChanges() {
  const days = Object.entries(state.meta.dirtyDays)
    .filter(([date]) => state.days[date])
    .map(([date, rev]) => ({ date, rev, data: copy(state.days[date]) }));
  const bodyRows = Object.entries(state.meta.dirtyBody).map(([date, rev]) => {
    const entry = state.body.find((e) => e.d === date);
    return { date, rev, deleted: !entry, w: entry?.w ?? null, waist: entry?.waist ?? null };
  });
  return { days, body: bodyRows };
}

export const pendingCount = () => Object.keys(state.meta.dirtyDays).length + Object.keys(state.meta.dirtyBody).length;

/** Marks uploaded records as done, unless they changed again while the upload ran. */
export function markUploaded({ days = [], body: bodyRows = [] }) {
  for (const { date, rev, data } of days) {
    if (state.meta.dirtyDays[date] === rev) {
      delete state.meta.dirtyDays[date];
      delete state.meta.baseDays[date];
    } else if (state.meta.dirtyDays[date]) state.meta.baseDays[date] = data;
  }
  for (const { date, rev } of bodyRows) {
    if (state.meta.dirtyBody[date] !== rev) continue;
    delete state.meta.dirtyBody[date];
    delete state.meta.deletedBody[date];
  }
  persist();
}

export const syncCursors = () => ({ days: state.meta.cursorDays, body: state.meta.cursorBody });

// Same contents, whatever order the fields are in: the database hands a record back with
// its fields rearranged, and that alone must not look like a change.
export function sameRecord(a, b) {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b || Array.isArray(a) !== Array.isArray(b)) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((k) => Object.hasOwn(b, k) && sameRecord(a[k], b[k]));
}

const isObject = (v) => !!v && typeof v === 'object';

/**
 * Puts together two versions of a record that both grew out of `base`. What only one side
 * changed is taken from that side, down to a single field of a single set. Where both
 * changed the same field, this device wins; for water the higher count does. (Adding the two
 * up would count twice when an upload arrived but its answer was lost on a weak signal.)
 */
export function mergeRecords(base, mine, theirs, key = '') {
  if (sameRecord(mine, theirs) || sameRecord(theirs, base)) return mine;
  if (sameRecord(mine, base)) return theirs;
  if (isObject(mine) && isObject(theirs) && Array.isArray(mine) === Array.isArray(theirs)) {
    const from = isObject(base) ? base : {};
    const out = Array.isArray(mine) ? [] : {};
    for (const k of new Set([...Object.keys(theirs), ...Object.keys(mine)])) {
      const v = mergeRecords(from[k], mine[k], theirs[k], k);
      if (v !== undefined) out[k] = v;
    }
    return out;
  }
  if (key === 'water') return Math.max(mine ?? 0, theirs ?? 0);
  return mine ?? theirs;
}

/**
 * Takes in rows downloaded from the server. A day with a change waiting to upload is merged
 * with the server's copy, so neither device's work is lost; the result then goes up. (A
 * restored backup has no common starting point and replaces the server copy, as does a
 * changed measurement.) Returns how many records changed here.
 */
export function applyDownloaded({ days = [], body: bodyRows = [] }) {
  let changed = 0;
  for (const row of days) {
    if (row.updated_at > state.meta.cursorDays) state.meta.cursorDays = row.updated_at;
    let next = row.data;
    if (state.meta.dirtyDays[row.day]) {
      if (!(row.day in state.meta.baseDays)) continue;
      next = mergeRecords(state.meta.baseDays[row.day] ?? undefined, state.days[row.day], row.data);
      state.meta.baseDays[row.day] = copy(row.data);
    }
    if (sameRecord(state.days[row.day], next)) continue;
    state.days[row.day] = copy(next);
    changed += 1;
  }
  for (const row of bodyRows) {
    if (row.updated_at > state.meta.cursorBody) state.meta.cursorBody = row.updated_at;
    if (state.meta.dirtyBody[row.day]) continue;
    const had = state.body.find((e) => e.d === row.day);
    const next = row.deleted || row.weight_kg === null ? null : { d: row.day, w: Number(row.weight_kg), ...(row.waist_cm === null ? {} : { waist: Number(row.waist_cm) }) };
    if (sameRecord(had ?? null, next)) continue;
    state.body = state.body.filter((e) => e.d !== row.day);
    if (next) state.body.push(next);
    changed += 1;
  }
  persist();
  return changed;
}
