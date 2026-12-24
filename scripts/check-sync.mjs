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

ok('different values are different', !store.sameRecord({ w: 1, r: 2 }, { w: 1, r: 3 }));
ok('a missing field is a difference', !store.sameRecord({ w: 1 }, { w: 1, r: undefined }));
ok('arrays keep their order', !store.sameRecord([1, 2], [2, 1]));
ok('an array is not an object', !store.sameRecord([], {}));

console.log(`sync: ${checks} checks, ${failures} failures`);
process.exitCode = failures ? 1 : 0;
