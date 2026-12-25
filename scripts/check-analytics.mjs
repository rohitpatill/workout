// Checks the stats calculations against small hand-worked examples.
// Run with: npm run check:analytics
const a = await import(new URL('../src/features/analytics/analytics.js', import.meta.url).href);

let failed = 0;
let run = 0;
const eq = (got, want, what) => {
  run++;
  if (JSON.stringify(got) !== JSON.stringify(want)) {
    failed++;
    console.log(`FAIL ${what}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`);
  }
};
const set = (w, r, done = true) => ({ w, r, done });

// 2026-12-07 is a Monday. Weeks: 23 Nov, 30 Nov, 7 Dec.
const days = {
  '2026-11-23': { sets: { press: [set(20, 10), set(20, 8)], curl: [set(8, 12)] } }, // volume 200+160+96 = 456
  '2026-11-25': { sets: { press: [set(22, 8), set(22, 8, false)], plank: [set('', 30)] } }, // 176; plank adds a set, no volume
  '2026-11-30': { sets: { press: [set(22, 10)], curl: [set(8, 12), set(10, 8)] } }, // 220+96+80 = 396
  '2026-12-02': { sets: { press: [set(20, 12)], plank: [set('', 45)] } }, // 240
  '2026-12-05': { sets: { curl: [set(10, 10)] } }, // 100
  '2026-12-06': { sets: { press: [set(30, 5, false)] }, meals: { a: true } }, // nothing done: not a session
  '2026-12-07': { sets: { press: [set(24, 8)], plank: [set('', 50)] } }, // 192
  '2026-12-08': { meals: {}, water: 3 }, // no sets at all
};

eq(a.weekOf('2026-12-07'), '2026-12-07', 'Monday is its own week start');
eq(a.weekOf('2026-12-13'), '2026-12-07', 'Sunday belongs to the week that began on Monday');
eq(a.weekOf('2027-01-01'), '2026-12-28', 'week start across a year end');

eq(a.sessions(days).map((s) => s.date), ['2026-11-23', '2026-11-25', '2026-11-30', '2026-12-02', '2026-12-05', '2026-12-07'], 'days with a done set are sessions');
eq(a.sessions(days)[0], { date: '2026-11-23', sets: 3, volume: 456, exercises: 2 }, 'first session totals');
eq(a.sessions(days)[1], { date: '2026-11-25', sets: 2, volume: 176, exercises: 2 }, 'undone sets ignored; timed set counts with no volume');

eq(a.weekly(days, '2026-12-09', 4), [
  { week: '2026-11-16', sessions: 0, sets: 0, volume: 0 },
  { week: '2026-11-23', sessions: 2, sets: 5, volume: 632 },
  { week: '2026-11-30', sessions: 3, sets: 6, volume: 736 },
  { week: '2026-12-07', sessions: 1, sets: 2, volume: 192 },
], 'weekly totals');

const s = a.summary(days, '2026-12-09', 2);
eq([s.workouts, s.sets, s.volume, s.thisWeek, s.since], [6, 13, 1560, 1, '2026-11-23'], 'summary totals');
eq(s.perWeek, 2.5, 'average over the full weeks trained before this one (2 and 3)');
eq(s.streak, 2, 'two full weeks met a 2-day plan; the running week does not break it');
eq(a.summary(days, '2026-12-09', 3).streak, 1, 'only last week met a 3-day plan');
eq(a.summary(days, '2026-12-09', 1).streak, 3, 'the running week counts once it meets the plan');
eq(a.summary(days, '2026-12-21', 2).streak, 0, 'a missed week ends the streak');
eq(a.summary({}, '2026-12-09', 3), { workouts: 0, sets: 0, volume: 0, thisWeek: 0, perWeek: null, streak: 0, since: null }, 'no logs');

const everyWeek = (perWeek) => Object.fromEntries(['2026-11-23', '2026-11-30', '2026-12-07'].flatMap((w) => Array.from({ length: perWeek }, (_, i) => [a.toKey(new Date(a.parseKey(w).getTime() + i * 86400000)), { sets: { press: [set(20, 8)] } }])));
eq([5, 4].map((k) => a.summary(everyWeek(k), '2026-12-15', 6).streak), [3, 0], 'a six-day plan forgives one missed day a week, not two');
eq(a.summary(everyWeek(2), '2026-12-15', 3).streak, 0, 'a three-day plan needs all three');

const groups = [['chest', 'Chest', ['press']], ['arms', 'Arms', ['curl']], ['core', 'Core', ['plank']], ['legs', 'Legs', ['squat']]];
eq(a.setsByGroup(days, '2026-11-30', '2026-12-07', groups), [{ id: 'chest', title: 'Chest', sets: 3 }, { id: 'arms', title: 'Arms', sets: 3 }, { id: 'core', title: 'Core', sets: 2 }], 'sets per group in a date range; empty groups left out');

const press = a.exerciseHistory(days, 'press');
eq(press.measure, 'kg', 'weighted exercise is measured in kg');
eq(press.points.map((p) => [p.date, p.value, p.topR]), [['2026-11-23', 20, 10], ['2026-11-25', 22, 8], ['2026-11-30', 22, 10], ['2026-12-02', 20, 12], ['2026-12-07', 24, 8]], 'top set per session');
const plank = a.exerciseHistory(days, 'plank');
eq([plank.measure, plank.points.map((p) => p.value)], ['reps', [30, 45, 50]], 'unweighted exercise is measured by its best set');
eq(a.exerciseHistory(days, 'squat'), { measure: 'reps', points: [] }, 'exercise never done');

eq(a.exercisesLogged(days), [{ ex: 'press', sessions: 5 }, { ex: 'curl', sessions: 3 }, { ex: 'plank', sessions: 3 }], 'exercises by number of sessions, ties by name');

eq(a.recentBests(days, '2026-11-01').map((b) => [b.ex, b.date, b.value, b.before]), [['press', '2026-12-07', 24, 22], ['plank', '2026-12-07', 50, 45], ['curl', '2026-12-05', 10, 10]], 'latest best per exercise, newest first');
eq(a.recentBests(days, '2026-12-08'), [], 'no bests after the cut-off');
eq(a.recentBests({ '2026-12-01': { sets: { press: [set(50, 5)] } } }, '2026-01-01'), [], 'a first session is not a best');

const reps = (...list) => Object.fromEntries(list.map(([w, r], i) => [`2026-12-0${i + 1}`, { sets: { press: [set(w, r)] } }]));
eq(a.recentBests(reps([20, 8], [20, 12]), '2026-12-01').map((b) => [b.value, b.topR, b.before, b.beforeR]), [[20, 12, 20, 8]], 'more reps with the same weight is a best');
eq(a.recentBests(reps([20, 8], [20, 8], [18, 20]), '2026-12-01'), [], 'the same again, or more reps with less weight, is not');
eq(a.recentBests(reps([20, 0], [20, 8]), '2026-12-01'), [], 'nor is a set whose earlier reps were never entered');

// ---------- insights.js: calendar, weekly report, recap, muscle map, written insights ----------
const n = await import(new URL('../src/features/analytics/insights.js', import.meta.url).href);
const hlOf = (ex) => ({ press: ['chest', 'arms'], curl: ['arms'], plank: ['core'] })[ex];
const meals = [{ id: 'a', kcal: 500, p: 40 }, { id: 'b', kcal: 700, p: 60 }];
const targets = { protein: 100, waterGlasses: 8 };
const body = [{ d: '2026-11-24', w: 100 }, { d: '2026-11-26', w: 99 }, { d: '2026-12-01', w: 98.6 }, { d: '2026-12-04', w: 98.4 }];
const days2 = { ...days, '2026-12-08': { meals: { a: true, b: true }, water: 8 }, '2026-12-09': { meals: { a: true }, water: 3 } };

eq(n.addDays('2026-12-31', 1), '2027-01-01', 'adding a day across a year end');
eq(n.addDays('2026-03-01', -1), '2026-02-28', 'going back across a month end');

const load = n.muscleLoad(days, '2026-11-30', '2026-12-07', hlOf);
eq([load.load.chest, load.load.arms, load.load.core, load.load.back], [3, 4.5, 2, 0], 'a set counts 1 for the main muscle and 0.5 for a helper');
eq([load.main.chest, load.main.arms, load.main.core], [3, 3, 2], 'main-muscle sets only');

const grid = n.monthGrid(days2, '2026-12', { meals, waterTarget: 8 });
eq([grid.length, grid[0][0].date, grid.at(-1).at(-1).date], [5, '2026-11-30', '2027-01-03'], 'December 2026 runs Monday 30 Nov to Sunday 3 Jan');
eq(grid.every((w) => w.length === 7), true, 'every calendar row has seven days');
const cell = (date) => grid.flat().find((c) => c.date === date);
eq([cell('2026-11-30').inMonth, cell('2026-12-01').inMonth, cell('2027-01-01').inMonth], [false, true, false], 'padding days are marked');
eq([cell('2026-12-02').level, cell('2026-12-05').level, cell('2026-12-06').level, cell('2026-11-30').level], [3, 2, 0, 3], 'level against the busiest day of the month (2 sets)');
eq([cell('2026-12-08').meals, cell('2026-12-08').water, cell('2026-12-09').meals, cell('2026-12-09').water, cell('2026-12-06').meals], [true, true, false, false, false], 'diet marks need every meal and the full water target');

eq(n.dayDetail(days, body, '2026-11-23', meals), {
  date: '2026-11-23', sets: 3, volume: 456,
  exercises: [{ ex: 'press', sets: [{ w: 20, r: 10 }, { w: 20, r: 8 }] }, { ex: 'curl', sets: [{ w: 8, r: 12 }] }],
  diet: { eaten: 0, total: 2, kcal: 0, protein: 0, water: 0 }, weight: null,
}, 'one day in detail');
eq(n.dayDetail(days2, body, '2026-12-08', meals).diet, { eaten: 2, total: 2, kcal: 1200, protein: 100, water: 8 }, 'a day of eating');
eq(n.dayDetail(days, body, '2026-12-04', meals).weight, 98.4, 'the weigh-in of that day');
eq(n.dayDetail(days, body, '2026-12-25', meals).sets, 0, 'a day with nothing logged');

eq(n.bestsBetween(days, '2026-11-01', '2026-12-31').map((b) => [b.date, b.ex, b.value, b.before]), [['2026-12-07', 'plank', 50, 45], ['2026-12-07', 'press', 24, 22], ['2026-12-05', 'curl', 10, 10], ['2026-12-02', 'plank', 45, 30], ['2026-11-30', 'curl', 10, 8], ['2026-11-30', 'press', 22, 22], ['2026-11-25', 'press', 22, 20]], 'every best, newest first');
eq(n.bestsBetween(days, '2026-12-03', '2026-12-04'), [], 'no bests in a quiet stretch');

eq(n.weekReport(days2, body, '2026-11-30', { planned: 3, meals, targets }), {
  week: '2026-11-30', sessions: 3, sets: 6, volume: 736, planned: 3, volumeBefore: 632, volumeChange: 16,
  dietDays: 1, proteinDays: 0, waterDays: 0, kcalAverage: 500, weight: 98.5, weightChange: -1, bests: 4,
}, 'a full week against the one before');
const thisWeek = n.weekReport(days2, body, '2026-12-07', { planned: 3, meals, targets });
eq([thisWeek.sessions, thisWeek.dietDays, thisWeek.proteinDays, thisWeek.waterDays, thisWeek.kcalAverage, thisWeek.weight, thisWeek.weightChange], [1, 2, 1, 1, 850, null, null], 'a running week; no weigh-ins means no weight change');
eq(n.weekReport({}, [], '2026-12-07').volumeChange, null, 'no change figure without two weeks of lifting');

const recap = n.sessionRecap(days, '2026-12-07');
eq([recap.sets, recap.volume, recap.bests, recap.last], [2, 192, 2, { date: '2026-12-02', sets: 2, volume: 240 }], 'recap totals; compared with the last session sharing half its exercises');
eq(recap.exercises, [
  { ex: 'press', sets: 1, measure: 'kg', value: 24, topW: 24, topR: 8, prev: { date: '2026-12-02', value: 20, topR: 12 }, change: 4, best: true, before: 22, beforeR: 10 },
  { ex: 'plank', sets: 1, measure: 'reps', value: 50, topW: 0, topR: 50, prev: { date: '2026-12-02', value: 45, topR: 45 }, change: 5, best: true, before: 45, beforeR: 45 },
], 'each exercise against its last session');
eq(n.sessionRecap(days, '2026-12-06'), null, 'no recap for a day with nothing done');
const first = n.sessionRecap(days, '2026-11-23');
eq([first.last, first.bests, first.exercises[0].prev, first.exercises[0].change], [null, 0, null, null], 'a first session has nothing to compare with');
eq(n.sessionRecap(days, '2026-12-02').exercises[0], { ex: 'press', sets: 1, measure: 'kg', value: 20, topW: 20, topR: 12, prev: { date: '2026-11-30', value: 22, topR: 10 }, change: -2, best: false, before: 22, beforeR: 10 }, 'a lighter day shows as a drop, not a best');

const nameOf = (ex) => ex[0].toUpperCase() + ex.slice(1);
const ctx = { days, body, today: '2026-12-09', planned: 3, meals, targets, hlOf, nameOf, goal: -1 };
eq(n.insights(ctx), [
  { id: 'week', tone: 'info', text: '1 of 3 planned workouts done this week, 5 days left.' },
  { id: 'bests', tone: 'good', text: '3 new bests in the last 7 days: Plank, Press and Curl.' },
  { id: 'volume', tone: 'good', text: 'You lifted 16% more last week than the week before (736 kg against 632 kg).' },
  { id: 'weight', tone: 'good', text: 'Your average weight is down 0.4 kg on the week before.' },
], 'insights on an ordinary Wednesday');
eq(n.insights({ ...ctx, goal: 1 }).at(-1).tone, 'info', 'weight moving away from the goal is only reported');
eq(n.insights({ ...ctx, today: '2026-12-12' }).map((i) => i.id), ['gap', 'bests', 'volume'], 'after 5 days off the gap comes first and the plain week line is dropped');
eq(n.insights({ ...ctx, today: '2026-12-12', planned: 4 })[1], { id: 'week', tone: 'warn', text: '1 of 4 planned workouts done and 2 days left this week.' }, 'a week that can no longer be completed');
eq(n.insights({ ...ctx, planned: 1 })[0], { id: 'week', tone: 'good', text: 'All 1 planned workout done this week.' }, 'plan met');
eq(n.insights({ ...ctx, days: {} }), [], 'nothing to say with no training');

const pressOnly = Object.fromEntries(['2026-11-30', '2026-12-02', '2026-12-04', '2026-12-07'].map((d) => [d, { sets: { press: [set(20, 10), set(20, 10), set(20, 10)] } }]));
const lop = { days: pressOnly, today: '2026-12-08', hlOf };
eq(n.insights({ ...lop, planRegions: ['chest', 'back', 'legs'] }).find((i) => i.id === 'missed'), { id: 'missed', tone: 'warn', text: 'No back and leg work logged in the last 2 weeks.' }, 'muscles the plan trains but the logs do not');
eq(n.insights({ ...lop, planRegions: ['chest'] }).some((i) => i.id === 'missed' || i.id === 'balance'), false, 'nothing said about muscles the plan leaves out');
const fed = { ...pressOnly };
for (const d of ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07']) fed[d] = { ...fed[d], meals: { a: true, b: d < '2026-12-06' }, water: 8 };
const diet = n.insights({ days: fed, today: '2026-12-08', meals, targets, hlOf, max: 9 });
eq(diet.find((i) => i.id === 'protein'), { id: 'protein', tone: 'good', text: 'Protein target reached on 5 of the last 7 days.' }, 'protein days at 90% of target');
eq(diet.find((i) => i.id === 'water'), { id: 'water', tone: 'good', text: 'Water target reached on 7 of the last 7 days.' }, 'a full week of water');

// A set that looks mistyped and has not been checked counts as done, but not its numbers.
const typed = (extra) => ({ '2026-12-01': { sets: { press: [{ w: 50, r: 10, done: true }] } }, '2026-12-08': { sets: { press: [{ w: 50, r: 10, done: true }, { w: 500, r: 10, done: true, ...extra }] } } });
eq([a.recentBests(typed({ odd: true }), '2026-12-01').length, a.sessions(typed({ odd: true })).at(-1).volume, a.sessions(typed({ odd: true })).at(-1).sets], [0, 500, 2], 'an unchecked mistake is no best and no volume');
eq(a.recentBests(typed({ sure: true }), '2026-12-01')[0]?.value, 500, 'a confirmed set is a best');
eq(n.sessionRecap({ '2026-12-08': { sets: { press: [{ w: 500, r: 10, done: true, odd: true }] } } }, '2026-12-08').exercises, [], 'a recap of nothing but an unchecked set');

console.log(`analytics checks: ${run}, failures: ${failed}`);
process.exitCode = failed ? 1 : 0;
