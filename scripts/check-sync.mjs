// Checks the local store against a stand-in for the server: a device's own upload must not
// come back as a change, real changes from another device must, and nothing unsent is lost.
//
//   node scripts/check-sync.mjs
const memory = {};
globalThis.localStorage = {
  getItem: (k) => memory[k] ?? null,
  setItem: (k, v) => void (memory[k] = String(v)),
  removeItem: (k) => void delete memory[k],
};
const store = await import(new URL('../src/shared/store.js', import.meta.url).href);

let failures = 0;
let checks = 0;
const ok = (name, pass) => {
  checks++;
  if (!pass) {
    failures++;
    console.log(`✗ ${name}`);
  }
};

// Postgres jsonb keeps shorter field names first, then alphabetical order.
const jsonb = (v) =>
  Array.isArray(v) ? v.map(jsonb) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort((a, b) => a.length - b.length || (a < b ? -1 : 1)).map((k) => [k, jsonb(v[k])])) : v;
const copy = (v) => JSON.parse(JSON.stringify(v));
let clock = 0;
const server = {};
const put = (day, data) => (server[day] = { day, data: jsonb(copy(data)), updated_at: `t${String(++clock).padStart(5, '0')}` });
const pull = () => store.applyDownloaded({ days: Object.values(server).filter((r) => r.updated_at > store.syncCursors().days) });
const push = () => {
  const p = store.pendingChanges();
  for (const d of p.days) put(d.date, d.data);
  store.markUploaded(p);
};

store.useAccount('someone');
const day = '2026-12-25';
for (let i = 0; i < 5; i++) {
  const sets = (store.dayLog(day).sets.bench ??= []);
  const s = {};
  sets.push(s);
  s.w = 40 + i;
  s.r = 10;
  s.done = true;
  store.dayLog(day).meals.lunch = true;
  store.save();
  ok(`set ${i + 1}: nothing to download before the upload`, pull() === 0);
  push();
  ok(`set ${i + 1}: coming back to the app does not look like a change`, pull() === 0);
}
ok('all five sets are still there', store.peekDay(day).sets.bench.length === 5 && store.peekDay(day).sets.bench[4].w === 44);

const other = copy(server[day].data);
other.water = 6;
put(day, other);
ok('a change from another device is taken in', pull() === 1 && store.peekDay(day).water === 6);

store.dayLog(day).water = 7;
store.save();
other.water = 2;
put(day, other);
ok('an unsent local change is not overwritten', pull() === 0 && store.peekDay(day).water === 7);
push();
ok('and it reaches the server', server[day].data.water === 7);
ok('after which nothing looks changed', pull() === 0 && store.pendingCount() === 0);

// A second device that has not heard of today's workout logs a glass of water.
const next = '2026-12-26';
const squat = [{ w: 60, r: 8, done: true }, { w: 60, r: 8, done: true }];
put(next, { sets: { squat }, meals: {}, supp: {}, water: 3 });
store.dayLog(next).water = 1;
store.save();
pull();
push();
ok('a glass of water does not erase the workout', server[next].data.sets.squat?.length === 2 && server[next].data.water === 3);

// Both devices go on with the same exercise.
const theirs = copy(server[next].data);
theirs.sets.squat.push({ w: 62.5, r: 6, done: true });
theirs.meals.lunch = true;
const mine = store.dayLog(next);
mine.sets.squat[1].r = 7;
mine.sets.press = [{ w: 20, r: 10, done: true }];
store.save();
put(next, theirs);
pull();
push();
const both = server[next].data;
ok('both sides of an exercise are kept', both.sets.squat.length === 3 && both.sets.squat[1].r === 7 && both.sets.squat[2].w === 62.5 && both.sets.press[0].w === 20 && both.meals.lunch === true);

// Undoing a tick right after it was uploaded: the server's older copy must not bring it back.
store.dayLog(next).sets.squat[0].done = false;
store.dayLog(next).swaps = { squat: 'press' };
store.save();
push();
delete store.dayLog(next).swaps;
store.dayLog(next).sets.squat[0].done = true;
store.save();
pull();
push();
ok('an undone change stays undone', !server[next].data.swaps && server[next].data.sets.squat[0].done === true);

// The warm-up has its own list, so the same exercise later in the workout stays undone.
(store.dayLog(next).warm ??= {}).walk = [{ r: 5, done: true }];
store.save();
ok('a warm-up tick does not tick the workout', store.doneCount(next, 'walk') === 0 && store.doneCount(next, 'walk', { warm: true }) === 1);
ok('the warm-up is remembered as a warm-up', store.lastSets('walk', '2026-12-27') === null && store.lastSets('walk', '2026-12-27', { warm: true }).sets[0].r === 5);
put(next, { ...copy(server[next].data), water: 4 });
pull();
push();
ok('and it syncs like the rest', server[next].data.warm.walk[0].done && server[next].data.water === 4);

// A change made while an upload is under way.
store.dayLog(next).water = 5;
store.save();
const sent = store.pendingChanges();
store.dayLog(next).water = 6;
store.save();
for (const d of sent.days) put(d.date, d.data);
store.markUploaded(sent);
pull();
push();
ok('a change made during an upload is counted once', server[next].data.water === 6 && store.peekDay(next).water === 6);

// A restored backup replaces what the server has.
store.importData(JSON.stringify({ days: { [next]: { sets: { squat: [{ w: 50, r: 5, done: true }] } } }, body: [] }));
put(next, { sets: { press: [{ w: 1, r: 1, done: true }] }, water: 9 });
pull();
push();
ok('a restored backup wins', server[next].data.sets.squat[0].w === 50 && !server[next].data.sets.press);

let refused = '';
try {
  store.importData('{"days":null}');
} catch (err) {
  refused = err.message;
}
ok('a file that is not a backup is refused and changes nothing', /Not a backup/.test(refused) && store.peekDay(next).sets.squat[0].w === 50);

ok('different values are different', !store.sameRecord({ w: 1, r: 2 }, { w: 1, r: 3 }));
ok('a missing field is a difference', !store.sameRecord({ w: 1 }, { w: 1, r: undefined }));
ok('arrays keep their order', !store.sameRecord([1, 2], [2, 1]));
ok('an array is not an object', !store.sameRecord([], {}));

console.log(`sync: ${checks} checks, ${failures} failures`);
process.exitCode = failures ? 1 : 0;
