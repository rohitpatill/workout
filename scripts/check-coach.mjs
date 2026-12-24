// Checks the weight suggestions against small worked examples.
//
//   node scripts/check-coach.mjs
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const imp = (p) => import(new URL(`../src/features/workout/${p}`, import.meta.url).href);
const { coach } = await imp('coach.js');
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
setCurrentPlan({ days: [{ items: [item('10')] }], warmup: [], loads: { press: { kg: [14, 18], per: 'each', step: 2 }, hinge: { kg: [30, 40], per: 'total', step: 5, hold: true } } });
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

console.log(`coach: ${checks} checks, ${failures} failures`);
process.exitCode = failures ? 1 : 0;
