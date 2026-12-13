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

const groups = [['chest', 'Chest', ['press']], ['arms', 'Arms', ['curl']], ['core', 'Core', ['plank']], ['legs', 'Legs', ['squat']]];
eq(a.setsByGroup(days, '2026-11-30', '2026-12-07', groups), [{ id: 'chest', title: 'Chest', sets: 3 }, { id: 'arms', title: 'Arms', sets: 3 }, { id: 'core', title: 'Core', sets: 2 }], 'sets per group in a date range; empty groups left out');

const press = a.exerciseHistory(days, 'press');
eq(press.measure, 'kg', 'weighted exercise is measured in kg');
eq(press.points.map((p) => [p.date, p.value, p.topR]), [['2026-11-23', 20, 10], ['2026-11-25', 22, 8], ['2026-11-30', 22, 10], ['2026-12-02', 20, 12], ['2026-12-07', 24, 8]], 'top set per session');
const plank = a.exerciseHistory(days, 'plank');
eq([plank.measure, plank.points.map((p) => p.value)], ['reps', [30, 45, 50]], 'unweighted exercise is measured by its best set');
eq(a.exerciseHistory(days, 'squat'), { measure: 'reps', points: [] }, 'exercise never done');

eq(a.exercisesLogged(days), [{ ex: 'press', sessions: 5 }, { ex: 'curl', sessions: 3 }, { ex: 'plank', sessions: 3 }], 'exercises by number of sessions, ties by name');

eq(a.recentBests(days, '2026-11-01').map((b) => [b.ex, b.date, b.value, b.before]), [['press', '2026-12-07', 24, 22], ['plank', '2026-12-07', 50, 45], ['curl', '2026-11-30', 10, 8]], 'latest best per exercise, newest first');
eq(a.recentBests(days, '2026-12-08'), [], 'no bests after the cut-off');
eq(a.recentBests({ '2026-12-01': { sets: { press: [set(50, 5)] } } }, '2026-01-01'), [], 'a first session is not a best');

console.log(`analytics checks: ${run}, failures: ${failed}`);
process.exitCode = failed ? 1 : 0;
