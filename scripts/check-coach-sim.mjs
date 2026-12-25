// Trains thousands of made-up lifters with the coach for months and checks that the advice
// is safe and useful for all of them. The lifters' real strength follows neither formula the
// coach uses: every one has their own trade between weight and reps, tires at their own
// rate, has good and bad days, stops early, mistypes, skips weeks and ignores advice.
//
//   node scripts/check-coach-sim.mjs [path of another coach.js to compare with]
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const at = (p) => new URL(`../src/features/workout/${p}`, import.meta.url).href;
const { coach } = await import(process.argv[2] ? new URL(process.argv[2], `file:///${process.cwd()}/`).href : at('coach.js'));
const { checkSet } = await import(at('coach.js'));
const { setCurrentPlan } = await import(at('plan.js'));

let seed = Number(process.env.SEED ?? 1) * 7919;
const rnd = () => ((seed = (seed * 48271) % 2147483647), seed / 2147483647);
const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-9)) * Math.cos(6.2832 * rnd());
const pick = (a) => a[Math.floor(rnd() * a.length)];

const LIFTS = [
  { kg: [4, 6], per: 'each', step: 1 }, { kg: [8, 12], per: 'each', step: 1 }, { kg: [14, 18], per: 'each', step: 2 },
  { kg: [15, 25], per: 'stack', step: 2.5 }, { kg: [40, 55], per: 'stack', step: 5 }, { kg: [40, 55], per: 'total', step: 2.5 },
  { kg: [60, 100], per: 'plates', step: 10 }, { kg: [30, 40], per: 'total', step: 5, hold: true },
];
const REPS = ['8–10', '10–12', '12–15', '8–12', '10', '12', '15'];
const range = (t) => { const m = t.match(/(\d+)(?:–(\d+))?/); return [+m[1], +(m[2] ?? m[1])]; };
const day = (n) => new Date(Date.UTC(2026, 0, 1 + n)).toISOString().slice(0, 10);

const stat = { sets: 0, hit: 0, crushed: 0, easy: 0, yoyo: 0, sessions: 0, bad: [] };
const fits = [];
const wrong = (why, x) => stat.bad.length < 12 && stat.bad.push(`${why}: ${JSON.stringify(x)}`);
const isUp = (a, b) => a > b + 1e-9;

const LIFTERS = Number(process.env.LIFTERS ?? 400);
for (let n = 0; n < LIFTERS; n++) {
  const load = pick(LIFTS);
  const reps = pick(REPS);
  const [lo, hi] = range(reps);
  const sets = pick([2, 3, 3, 4]);
  setCurrentPlan({ days: [], warmup: [], loads: { x: load } });
  const item = { ex: 'x', sets, reps };
  // The lifter: real maximum, how much a rep costs, how fast they tire, and their habits.
  let max = load.kg[1] * (1.4 + rnd() * 1.6);
  const slope = 14 + rnd() * 22;
  const tire = 0.015 + rnd() * 0.06;
  const gain = rnd() * 0.012;
  const spare = pick([0, 1, 2]); // reps they leave in reserve
  const greedy = pick([0, 0, 1]); // does more than the target when it is easy
  const careful = rnd() < 0.15;
  const can = (w, fresh) => Math.max(0, Math.floor(slope * ((max * fresh) / w - 1) + 1));
  const log = [];
  let date = 0;
  let raises = [];
  for (let k = 0; k < 40; k++) {
    date += rnd() < 0.03 ? 20 + Math.floor(rnd() * 60) : pick([3, 4, 7]);
    const today = day(date);
    const form = 1 + gauss() * 0.025 - (rnd() < 0.05 ? 0.1 : 0);
    const done = [];
    let used = null;
    for (let i = 0; i < sets; i++) {
      const c = coach('x', item, log, done, sets, today, { careful });
      const s = c.sets[i];
      const first = String(s.w).includes('–');
      const w = first ? load.kg[0] : Number(s.w);
      if (!Number.isFinite(w) || w <= 0 || (s.r !== '' && !(s.r >= 1 && s.r <= 60)) || /NaN|undefined|Infinity|null/.test(c.header + s.hint)) wrong('broken advice', { load, reps, s, header: c.header });
      const before = done.at(-1);
      if (before && !load.hold && before.r < lo - 1 && isUp(w, before.w)) wrong('raised after a failed set', { before, w });
      if (before && load.hold && isUp(w, before.w)) wrong('raised a held lift during the session', { before, w });
      if (before && before.r >= hi && w < before.w - 1e-9) wrong('lowered after a good set', { before, w, load, reps });
      if (before && before.r >= hi + 2 && isUp(w, Math.max(before.w * 1.2, before.w + load.step))) wrong('jump too big', { before, w });
      if (!before && used === null && log[0] && isUp(w, Math.max(...log[0].sets.map((x) => x.w)) * 1.1 + load.step) && process.argv[2] === undefined && log.length > 1 && isUp(w, Math.max(...log[1].sets.map((x) => x.w)) + load.step)) wrong('session jump too big', { last: log[0].sets, w });
      const could = can(w, form * (1 - tire * i));
      const r = Math.max(1, Math.min(could, greedy ? could - spare : hi, 40));
      // Nobody's honest set may be questioned, and a slipped finger must always be noticed.
      if (checkSet('x', item, log, { w, r, done: true })) wrong('an honest set was questioned', { w, r, last: log[0]?.sets });
      if (log.length > 1 && rnd() < 0.02) {
        const slip = { w: w * 10, r, done: true };
        if (w >= 1 && !checkSet('x', item, log, slip)) wrong('a slip was not noticed', { slip, last: log[0].sets });
        const a = coach('x', item, log, [...done, slip], sets + 1, today, { careful }).sets[i + 1].w;
        const b = i === 0 ? coach('x', item, log, [], sets + 1, today, { careful }).sets[0].w : null;
        if (b !== null && a !== b) wrong('a slip changed the next set', { slip, a, b });
      }
      done.push({ w, r, done: true });
      used = w;
      if (k >= 4) {
        stat.sets++;
        if (r >= lo) stat.hit++;
        if (r < lo - 2) { stat.crushed++; const why = !before ? (log[0] && isUp(w, Math.max(...log[0].sets.map((x) => x.w))) ? 'first set, raised' : 'first set, same or less') + ' | ' + c.header.replace(/[\d.]+/g, '#').slice(0, 60) : isUp(w, before.w) ? 'raised in session' : before.w === w ? 'kept in session after ' + (before.r - lo) : 'lowered but still'; (stat.why ??= {})[why] = (stat.why[why] ?? 0) + 1; }
        if (could >= hi + 5) stat.easy++;
        if (r >= lo - 1 && could < hi + 5) stat.good = (stat.good ?? 0) + 1;
      }
    }
    if (log[0]) raises.push(Math.sign(done[0].w - log[0].sets[0].w));
    stat.sessions++;
    log.unshift({ date: today, sets: done });
    log.length = Math.min(log.length, 8);
    max *= 1 + gain * (1 - k / 60);
  }
  const moves = raises.filter(Boolean);
  for (let i = 1; i < moves.length; i++) if (moves[i] !== moves[i - 1]) stat.yoyo++;
  // How close the last sessions are to the weight this person could really use.
  let right = load.step;
  while (can(right + load.step, 1 - tire * (sets - 1)) >= lo) right += load.step;
  if (!load.hold) fits.push(log[0].sets.at(-1).w / right);
}
fits.sort((a, b) => a - b);
const pct = (a, b) => +((100 * a) / b).toFixed(1);
console.log(`lifters ${LIFTERS}, sets ${stat.sets}`);
const out = { rightWeight: pct(stat.good, stat.sets), hitTarget: pct(stat.hit, stat.sets), farTooHeavy: pct(stat.crushed, stat.sets), farTooLight: pct(stat.easy, stat.sets), upDownFlips: +(stat.yoyo / LIFTERS).toFixed(2), weightVsRight: [0.1, 0.5, 0.9].map((q) => +fits[Math.floor(q * fits.length)].toFixed(2)) };
console.log(JSON.stringify(out));
if (process.env.WHY) console.log(Object.entries(stat.why ?? {}).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, v]) => `${pct(v, stat.sets)}% ${k}`).join('\n'));
// The coach before this one managed 50-53% at the right weight with 1.4-1.7% far too heavy.
if (LIFTERS >= 300 && !process.argv[2]) {
  if (out.rightWeight < 56) wrong('too few sets at the right weight', out);
  if (out.farTooHeavy > 1.8) wrong('too many sets far too heavy', out);
}
stat.bad.forEach((b) => console.log('✗', b));
process.exitCode = stat.bad.length ? 1 : 0;
