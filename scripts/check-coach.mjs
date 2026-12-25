// Checks the weight suggestions against small worked examples.
//
//   node scripts/check-coach.mjs
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const imp = (p) => import(new URL(`../src/features/workout/${p}`, import.meta.url).href);
const { checkSet, coach, needsCare, working } = await imp('coach.js');
const { LOADS } = await imp('loads.js');
const { setCurrentPlan } = await imp('plan.js');

let failures = 0;
let checks = 0;
const eq = (name, got, want) => {
  checks++;
  if (JSON.stringify(got) !== JSON.stringify(want)) {
    failures++;
    console.log(`✗ ${name}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
  }
};

const item = (reps, sets = 3) => ({ ex: 'press', sets, reps });
setCurrentPlan({ days: [{ items: [item('10')] }], warmup: [], loads: { press: { kg: [14, 18], per: 'each', step: 2 }, hinge: { kg: [30, 40], per: 'total', step: 5, hold: true }, stack: { kg: [45, 55], per: 'stack', step: 5 }, raise: { kg: [4, 6], per: 'each', step: 1 }, free: { bw: true, note: 'Note.' } } });
const TODAY = '2026-12-25';
const did = (w, reps, date = '2026-12-18') => ({ date, sets: reps.map((r) => ({ w, r, done: true })) });
const ask = (reps, sessions, saved = [], ex = 'press') => coach(ex, item(reps), sessions, saved, 3, TODAY);
const first = (c) => [c.sets[0].w, c.sets[0].r];

eq('first session shows the range', first(ask('8–10', [])), ['14–18', '']);
eq('top of the range on every set: up, aiming low again', first(ask('8–10', [did(20, [10, 10, 10])])), ['22', 8]);
eq('inside the range: same weight and reps', first(ask('8–10', [did(20, [9, 9, 8])])), ['20', 9]);
eq('a lighter set does not earn a jump', first(ask('8–10', [{ date: '2026-12-18', sets: [{ w: 20, r: 10 }, { w: 18, r: 10 }, { w: 18, r: 10 }] }])), ['20', 10]);
eq('fewer sets than planned do not earn a jump', first(ask('8–10', [did(20, [10, 10])])), ['20', 10]);
eq('one rep short: stay', first(ask('8–10', [did(20, [7, 7, 7])])), ['20', 7]);
eq('one rep short twice: down', first(ask('8–10', [did(20, [7, 7, 7]), did(20, [7, 7, 7], '2026-12-11')])), ['18', 8]);
eq('clearly short: down', first(ask('8–10', [did(20, [5, 5, 5])])), ['18', 8]);
eq('one number, reached once: once more', first(ask('10', [did(20, [10, 10, 10])])), ['20', 10]);
eq('one number, reached twice: up', first(ask('10', [did(20, [10, 10, 10]), did(20, [10, 10, 10], '2026-12-11')])), ['22', 10]);
eq('one number, reached at a lighter weight before: once more', first(ask('10', [did(20, [10, 10, 10]), did(18, [10, 10, 10], '2026-12-11')])), ['20', 10]);
eq('one number, clearly easy: up at once', first(ask('10', [did(20, [12, 12, 12])])), ['22', 10]);
eq('one number, one rep short: stay', first(ask('10', [did(18, [9, 10, 9])])), ['18', 9]);

eq('13 days off: carry on', first(ask('8–10', [did(20, [10, 10, 10], '2026-12-12')])), ['22', 8]);
eq('two weeks off: same weight, not up', first(ask('8–10', [did(20, [10, 10, 10], '2026-12-11')])), ['20', 8]);
eq('a month off: a step down', first(ask('8–10', [did(20, [10, 10, 10], '2026-11-25')])), ['18', 8]);
eq('half a year off: a quarter down', first(ask('8–10', [did(20, [10, 10, 10], '2026-06-25')])), ['14', 8]);
eq('a break also eases a held lift', first(ask('8', [did(60, [8, 8, 8], '2026-11-20')], [], 'hinge')), ['50', 8]);
eq('a held lift never goes up by itself', first(ask('8', [did(60, [12, 12, 12])], [], 'hinge')), ['60', 8]);
eq('a light weight is never brought down to nothing', first(ask('8–10', [did(2, [5, 5, 5])])), ['2', 5]);

// Ticking every set without typing repeats the plan; on its own that must not climb.
let log = [did(16, [10, 10, 10], '2026-11-01')];
let day = 1;
for (let i = 0; i < 6; i++) {
  const date = `2026-11-${String((day += 4)).padStart(2, '0')}`;
  const c = coach('press', item('8–10'), log, [], 3, date);
  log = [{ date, sets: c.sets.map((s) => ({ w: Number(s.w), r: s.r, done: true })) }, ...log];
}
eq('six sessions of only ticking rise by one step', log[0].sets[0].w, 18);

const today = (r) => [{ w: 20, r, done: true }];
const second = (r) => ask('8–10', [did(20, [9, 9, 9])], today(r)).sets[1].w;
eq('during the session: easy, on target, one short, clearly short', [second(12), second(9), second(7), second(5)], ['22', '20', '20', '18']);
eq('a target with no number still suggests the weight', first(ask('near failure', [did(20, [15, 12, 9])])), ['20', '']);

// ---- between sessions ----
const ago = (n) => new Date(Date.parse(`${TODAY}T00:00Z`) - n * 86400000).toISOString().slice(0, 10);
const mix = (n, ...pairs) => ({ date: ago(n), sets: pairs.map(([w, r]) => ({ w, r, done: true })) });
const same = (n, w, ...reps) => mix(n, ...reps.map((r) => [w, r]));
const start = (reps, sessions, ex = 'stack', opts = {}) => coach(ex, item(reps), sessions, [], 3, TODAY, opts).sets[0].w;
eq('warm-up sets before the real weight are seen through', start('8–10', [mix(3, [30, 10], [40, 10], [50, 9], [50, 8])]), '50');
eq('one low set at a new weight is a try, not the new level', start('8–10', [mix(3, [50, 12], [50, 11], [60, 8])]), '55');
eq('a mistyped session does not steer the next', start('8–10', [mix(3, [500, 9], [50, 9], [50, 9]), same(7, 50, 9, 9, 9)]), '50');
eq('one light day: back to the usual weight', start('8–10', [same(3, 35, 10, 10, 10), same(7, 50, 9, 9, 9)]), '50');
eq('two light days: taken at their word', start('8–10', [same(3, 35, 9, 9, 9), same(7, 35, 9, 9, 9), same(10, 50, 9, 9, 9)]), '35');
eq('a light day is respected for someone who must be careful', start('8–10', [same(3, 35, 9, 9, 9), same(7, 50, 9, 9, 9)], 'stack', { careful: true }), '35');
eq('one bad day at a proven weight: try again', start('8–10', [same(3, 50, 5, 5, 5), same(7, 50, 9, 9, 8)]), '50');
eq('a heavy day elsewhere in the week does not set a light day', start('12–15', [same(3, 70, 5, 5, 5), same(6, 50, 13, 12, 12)]), '50');
eq('far too heavy: straight to a weight that fits', start('11', [same(3, 80, 3, 3, 3)]), '60');
eq('very easy: more than one step, at most 10%', start('8–10', [same(3, 100, 15, 15, 15)]), '110');
eq('very easy but careful: one step', start('8–10', [same(3, 100, 15, 15, 15)], 'stack', { careful: true }), '105');
eq('a big jump on a light weight needs more reps first', [start('12–15', [same(3, 4, 15, 15, 15)], 'raise'), start('12–15', [same(3, 4, 18, 18, 18)], 'raise')], ['4', '5']);
eq('or the same reps again and again', start('12–15', [3, 6, 9, 12].map((n) => same(n, 4, 15, 15, 15)), 'raise'), '5');
eq('a jump that failed before needs a rep more', start('8–10', [same(3, 20, 10, 10, 10), same(7, 22, 5, 5, 5), same(10, 20, 10, 10, 10)], 'press'), '20');
eq('smaller plates that were used are used again', start('8–10', [same(3, 52.5, 10, 10, 10), same(7, 50, 10, 10, 10)]), '55');
eq('dumbbells in 2.5s are noticed', start('8–10', [same(3, 22.5, 10, 10, 10), same(7, 20, 10, 10, 10)], 'press'), '25');
eq('a held lift comes down when it was too heavy', start('8', [same(3, 60, 5, 5, 5)], 'hinge'), '55');
eq('older or careful: two weeks off already eases back', start('8–10', [same(16, 50, 9, 9, 9)], 'stack', { careful: true }), '45');

// ---- within the session ----
const usual = [same(3, 50, 11, 11, 11), same(7, 50, 11, 11, 10)];
const after = (sets, sessions = usual, reps = '11', ex = 'stack', opts = {}) => {
  const done = sets.map(([w, r, more]) => ({ w, r, done: true, ...more }));
  const c = coach(ex, item(reps), sessions, done, done.length + 1, TODAY, opts).sets[done.length];
  return [c.w, c.r];
};
eq('60 kg for 15 when 50 for 11 was asked: 65 next', after([[60, 15]]), ['65', 11]);
eq('huge set: up, but by no more than 20%', after([[50, 25]]), ['60', 11]);
eq('careful: one step only', after([[50, 25]], usual, '11', 'stack', { careful: true }), ['55', 11]);
eq('80 for 3: straight to a weight that fits', after([[80, 3]]), ['60', 11]);
eq('a warm-up set does not lower the session', after([[30, 11]]), ['50', 11]);
eq('staying light on purpose is respected', after([[30, 11], [30, 11]]), ['30', 11]);
eq('a weight that failed today is not offered again', after([[60, 7], [55, 13]])[0], '55');
eq('reps falling away: down before the next set fails', after([[50, 10], [50, 8]], [], '8–10')[0], '45');
eq('easy, but the next weight is too big a jump: more reps', after([[2, 17]], [], '12–15', 'raise'), ['2', 16]);
eq('a held lift: never up, down when too heavy, back when far above', [after([[60, 14]], [same(3, 60, 8, 8, 8)], '8', 'hinge')[0], after([[60, 4]], [same(3, 60, 8, 8, 8)], '8', 'hinge')[0], after([[80, 8]], [same(3, 60, 8, 8, 8)], '8', 'hinge')[0]], ['60', '50', '60']);
eq('a marked typing mistake is passed over', after([[50, 11], [500, 11, { odd: true }]]), ['50', 11]);
eq('so is one that was not marked', after([[50, 11], [500, 11]]), ['50', 11]);
eq('correcting a set gives the advice for the corrected set', after([[50, 11]]), ['50', 11]);

// ---- typing mistakes ----
const odd = (w, r, sessions = usual, ex = 'stack') => {
  const d = checkSet(ex, item('8–12'), sessions, { w, r, done: true });
  return d && (d.fix ? [d.fix.w, d.fix.r] : 'no guess');
};
eq('one zero too many', odd(500, 10), [50, 10]);
eq('weight and reps swapped', odd(10, 50), [50, 10]);
eq('pounds for kilos', odd(110, 10), [50, 10]);
eq('a missing decimal point', odd(225, 10, [same(3, 22.5, 10, 10, 10)]), [22.5, 10]);
eq('reps with a digit too many', odd(50, 100), [50, 10]);
eq('a strong day is not a mistake', [odd(60, 15), odd(70, 11), odd(80, 6), odd(30, 25)], [null, null, null, null]);
eq('a strong first session is not a mistake', [odd(120, 10, []), odd(180, 5, [])], [null, null]);
eq('an absurd first session is', odd(500, 10, []), [50, 10]);
eq('confirmed by the person: accepted', checkSet('stack', item('8–12'), usual, { w: 500, r: 10, sure: true }), null);

// ---- bodyweight and time ----
const free = (reps, sessions, grow = true) => coach('free', item(reps), sessions, [], 3, TODAY, { grow }).header;
eq('bodyweight: every set at the top asks for more', /^You reached 10 reps/.test(free('8–10', [same(3, null, 10, 10, 10)])), true);
eq('a stretch or warm-up keeps only its note', free('30 sec', [same(3, null, 30, 30, 30)], false), 'Note.');

eq('who must build up slowly', [needsCare('rdl', null, [{ area: 'lower_back' }]), needsCare('db-curl', null, [{ area: 'lower_back' }]), needsCare('db-curl', null, [])], [true, false, false]);
eq('no sets, or only marked ones: no working weight', [working([]), working([{ w: 500, r: 1, odd: true }])], [null, null]);

// ---- anything a person could type, for every exercise ----
let state = 7;
const rnd = () => ((state = (state * 48271) % 2147483647), state / 2147483647);
const any = (list) => list[Math.floor(rnd() * list.length)];
setCurrentPlan({ days: [], warmup: [], loads: LOADS });
let bad = 0;
for (const ex of Object.keys(LOADS))
  for (let n = 0; n < 250; n++) {
    const set = () => ({ w: any([0, 0.5, 1, 2.5, 7, 10, 22.5, 50, 110, 500, 9999, undefined, null]), r: any([0, 1, 5, 8, 10, 15, 30, 100, undefined]), done: rnd() < 0.8, ...(rnd() < 0.1 ? { odd: true } : {}) });
    const list = (max) => Array.from({ length: Math.floor(rnd() * max) }, set);
    const past = Array.from({ length: Math.floor(rnd() * 8) }, (_, i) => ({ date: ago((i + 1) * any([3, 7, 40])), sets: [set(), ...list(4)] }));
    const c = coach(ex, { sets: 3, reps: any(['8–10', '10', '12–15', 'near failure', '45 sec', '10 each side', '5 min']) }, past, list(4), 5, TODAY, { careful: rnd() < 0.3, grow: rnd() < 0.5 });
    checks++;
    const w = c.sets.map((s) => s.w);
    if (c.sets.length !== 5 || /NaN|undefined|null|Infinity/.test(JSON.stringify(c)) || w.some((x) => x !== '' && !/^\d+(\.\d+)?(–\d+(\.\d+)?)?$/.test(x))) if (bad++ < 5) eq(`broken advice for ${ex}`, c, 'plain numbers');
  }

console.log(`coach: ${checks} checks, ${failures} failures`);
process.exitCode = failures ? 1 : 0;
