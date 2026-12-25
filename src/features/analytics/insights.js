// Day-by-day and week-by-week numbers: the calendar, the weekly report, the workout recap,
// the muscle map and the short written insights. Pure functions like analytics.js: plain
// data in, plain data out, checked by scripts/check-analytics.mjs.
//
// Shared inputs:
//   days   the day logs ({ 'YYYY-MM-DD': { sets, meals, water } })
//   body   weigh-ins ([{ d: 'YYYY-MM-DD', w: kg }])
//   meals  the diet's meals ([{ id, kcal, p }]); a meal counts when log.meals[id] is set
//   hlOf   (exId) => the muscle regions an exercise works, the main one first
import { beats, bestOf, doneSets, exerciseHistory, parseKey, toKey, weekOf } from './analytics.js';

export const addDays = (dateKey, n) => {
  const d = parseKey(dateKey);
  d.setDate(d.getDate() + n);
  return toKey(d);
};
const daysBetween = (from, to) => Math.round((parseKey(to) - parseKey(from)) / 86400000);
const round1 = (n) => Math.round(n * 10) / 10;
const sum = (list, f) => list.reduce((total, x) => total + f(x), 0);

// The muscle regions the 3D figure can colour, in the order they are listed.
export const REGIONS = [
  ['chest', 'Chest'],
  ['back', 'Back'],
  ['shoulders', 'Shoulders'],
  ['arms', 'Arms'],
  ['forearms', 'Forearms'],
  ['core', 'Core'],
  ['glutes', 'Glutes'],
  ['legs', 'Thighs'],
  ['calves', 'Calves'],
];
const UPPER = ['chest', 'back', 'shoulders', 'arms', 'forearms'];
const LOWER = ['glutes', 'legs', 'calves'];

/** What was eaten and drunk on one day. */
function dietOf(log, meals) {
  const eaten = (meals ?? []).filter((m) => log?.meals?.[m.id]);
  return { eaten: eaten.length, total: meals?.length ?? 0, kcal: sum(eaten, (m) => m.kcal), protein: sum(eaten, (m) => m.p), water: log?.water ?? 0 };
}

/**
 * Work per muscle region between two date keys (inclusive). A done set adds 1 to the
 * exercise's main region and 0.5 to each region that helps. `main` counts only the main
 * region, in whole sets.
 */
export function muscleLoad(days, from, to, hlOf) {
  const load = Object.fromEntries(REGIONS.map(([id]) => [id, 0]));
  const main = Object.fromEntries(REGIONS.map(([id]) => [id, 0]));
  for (const [date, log] of Object.entries(days ?? {})) {
    if (date < from || date > to) continue;
    for (const s of doneSets(log)) {
      (hlOf(s.ex) ?? []).forEach((region, i) => {
        if (!(region in load)) return;
        load[region] += i === 0 ? 1 : 0.5;
        if (i === 0) main[region] += 1;
      });
    }
  }
  return { load, main };
}

/**
 * The weeks of a month ('YYYY-MM') as rows of seven days, Monday first, padded with the
 * neighbouring months' days. `level` is 0 for no training, then 1 to 3 by how the day's
 * set count compares with the month's busiest day.
 */
export function monthGrid(days, month, { meals = [], waterTarget = 0 } = {}) {
  const [y, m] = month.split('-').map(Number);
  const last = toKey(new Date(y, m, 0));
  const cells = [];
  for (let date = weekOf(`${month}-01`); date <= last || cells.length % 7; date = addDays(date, 1)) {
    const log = days?.[date];
    const diet = dietOf(log, meals);
    cells.push({
      date,
      inMonth: date.slice(0, 7) === month,
      sets: doneSets(log).length,
      meals: diet.total > 0 && diet.eaten >= diet.total,
      water: waterTarget > 0 && diet.water >= waterTarget,
    });
  }
  const most = Math.max(0, ...cells.filter((c) => c.inMonth).map((c) => c.sets));
  for (const c of cells) c.level = c.sets ? Math.min(3, Math.max(1, Math.ceil((c.sets / Math.max(most, 1)) * 3))) : 0;
  const weeks = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

/** Everything recorded on one day. */
export function dayDetail(days, body, date, meals) {
  const log = days?.[date];
  const byEx = {};
  for (const s of doneSets(log)) (byEx[s.ex] ??= []).push({ w: s.w, r: s.r });
  const all = Object.values(byEx).flat();
  return {
    date,
    sets: all.length,
    volume: Math.round(sum(all, (s) => s.w * s.r)),
    exercises: Object.entries(byEx).map(([ex, sets]) => ({ ex, sets })),
    diet: dietOf(log, meals),
    weight: (body ?? []).find((e) => e.d === date)?.w ?? null,
  };
}

/** Every time an exercise beat all its earlier sessions, between two date keys. */
export function bestsBetween(days, from, to) {
  const exercises = new Set();
  for (const log of Object.values(days ?? {})) for (const s of doneSets(log)) exercises.add(s.ex);
  const out = [];
  for (const ex of exercises) {
    const { measure, points } = exerciseHistory(days, ex);
    let best = null;
    for (const p of points) {
      if (best && !beats(p, best)) continue;
      if (best && p.date >= from && p.date <= to) out.push({ ex, date: p.date, value: p.value, before: best.value, measure, topR: p.topR, beforeR: best.topR });
      best = p;
    }
  }
  return out.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.ex < b.ex ? -1 : 1));
}

const weekTotals = (days, week) => {
  let sessions = 0;
  let sets = 0;
  let volume = 0;
  for (let i = 0; i < 7; i++) {
    const done = doneSets(days?.[addDays(week, i)]);
    if (!done.length) continue;
    sessions += 1;
    sets += done.length;
    volume += sum(done, (s) => s.w * s.r);
  }
  return { sessions, sets, volume: Math.round(volume) };
};
const averageWeight = (body, from, to) => {
  const list = (body ?? []).filter((e) => e.d >= from && e.d <= to && e.w > 0);
  return list.length ? sum(list, (e) => e.w) / list.length : null;
};

/**
 * One week (its Monday as `week`) against the plan and against the week before.
 * A diet target counts as reached at 90% of it. Days with no meal ticked are left out of
 * the diet numbers and reported as not logged.
 */
export function weekReport(days, body, week, { planned = 0, meals = [], targets = {} } = {}) {
  const now = weekTotals(days, week);
  const before = weekTotals(days, addDays(week, -7));
  let logged = 0;
  let proteinDays = 0;
  let waterDays = 0;
  let kcal = 0;
  for (let i = 0; i < 7; i++) {
    const diet = dietOf(days?.[addDays(week, i)], meals);
    if (targets.waterGlasses && diet.water >= targets.waterGlasses) waterDays += 1;
    if (!diet.eaten) continue;
    logged += 1;
    kcal += diet.kcal;
    if (targets.protein && diet.protein >= targets.protein * 0.9) proteinDays += 1;
  }
  const weightNow = averageWeight(body, week, addDays(week, 6));
  const weightBefore = averageWeight(body, addDays(week, -7), addDays(week, -1));
  return {
    week,
    ...now,
    planned,
    volumeBefore: before.volume,
    volumeChange: before.volume > 0 && now.volume > 0 ? Math.round(((now.volume - before.volume) / before.volume) * 100) : null,
    dietDays: logged,
    proteinDays,
    waterDays,
    kcalAverage: logged ? Math.round(kcal / logged) : null,
    weight: weightNow === null ? null : round1(weightNow),
    weightChange: weightNow === null || weightBefore === null ? null : round1(weightNow - weightBefore),
    bests: bestsBetween(days, week, addDays(week, 6)).length,
  };
}

/**
 * One session looked back on: totals, each exercise against the last time it was done,
 * new bests, and the most recent earlier session that shared at least half its exercises.
 * Null when nothing was ticked that day.
 */
export function sessionRecap(days, date) {
  const today = dayDetail(days, [], date, []);
  if (!today.sets) return null;
  const exercises = today.exercises.flatMap(({ ex, sets }) => {
    const { measure, points } = exerciseHistory(days, ex);
    const now = points.find((p) => p.date === date);
    if (!now) return [];
    const earlier = points.filter((p) => p.date < date);
    const prev = earlier.at(-1) ?? null;
    const bestBefore = bestOf(earlier);
    return {
      ex,
      sets: sets.length,
      measure,
      value: now.value,
      topW: now.topW,
      topR: now.topR,
      prev: prev ? { date: prev.date, value: prev.value, topR: prev.topR } : null,
      change: prev ? round1(now.value - prev.value) : null,
      best: !!bestBefore && beats(now, bestBefore),
      before: bestBefore?.value ?? null,
      beforeR: bestBefore?.topR ?? null,
    };
  });
  const mine = new Set(exercises.map((e) => e.ex));
  let last = null;
  for (const other of Object.keys(days ?? {}).filter((d) => d < date).sort().reverse()) {
    const theirs = new Set(doneSets(days[other]).map((s) => s.ex));
    if (!theirs.size) continue;
    const shared = [...mine].filter((ex) => theirs.has(ex)).length;
    if (shared * 2 < mine.size) continue;
    const then = dayDetail(days, [], other, []);
    last = { date: other, sets: then.sets, volume: then.volume };
    break;
  }
  return { date, sets: today.sets, volume: today.volume, exercises, bests: exercises.filter((e) => e.best).length, last };
}

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const list = (names) => (names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

/**
 * Up to `max` short sentences about the last days, most useful first. Every sentence
 * comes from a fixed rule on logged numbers; nothing is guessed. `tone` is 'good',
 * 'warn' or 'info'. `planRegions` are the regions the person's plan trains as a main
 * muscle, so nobody is told off for skipping something their plan leaves out.
 * `goal` is -1 when the person wants to lose weight, 1 to gain, 0 otherwise.
 */
export function insights({ days, body = [], today, planned = 0, meals = [], targets = {}, hlOf = () => [], nameOf = (ex) => ex, planRegions = null, goal = 0, max = 4 }) {
  const out = [];
  const say = (id, tone, text) => out.push({ id, tone, text });
  const trained = Object.keys(days ?? {})
    .filter((d) => d <= today && doneSets(days[d]).length)
    .sort();
  if (!trained.length) return out;

  // 1. A long gap since the last session.
  const gap = daysBetween(trained.at(-1), today);
  if (gap >= 4) say('gap', 'warn', `Your last workout was ${gap} days ago. A short session today gets you going again.`);

  // 2. This week against the plan.
  const week = weekOf(today);
  const done = trained.filter((d) => d >= week).length;
  const daysLeft = 6 - daysBetween(week, today) + (trained.at(-1) === today ? 0 : 1);
  if (planned > 0) {
    if (done >= planned) say('week', 'good', `All ${plural(planned, 'planned workout')} done this week.`);
    else if (planned - done > daysLeft) say('week', 'warn', `${done} of ${planned} planned workouts done and ${plural(daysLeft, 'day')} left this week.`);
    else if (gap < 4) say('week', 'info', `${done} of ${planned} planned workouts done this week, ${plural(daysLeft, 'day')} left.`);
  }

  // 3. New bests in the last 7 days.
  const bests = [...new Set(bestsBetween(days, addDays(today, -6), today).map((b) => b.ex))];
  if (bests.length) say('bests', 'good', `${plural(bests.length, 'new best')} in the last 7 days: ${bests.length > 3 ? `${bests.slice(0, 3).map(nameOf).join(', ')} and ${bests.length - 3} more` : list(bests.map(nameOf))}.`);

  // 4. Balance over the last 14 days, once there is enough to judge.
  const { main } = muscleLoad(days, addDays(today, -13), today, hlOf);
  const total = sum(Object.values(main), (n) => n);
  if (total >= 12) {
    const inPlan = (region) => !planRegions || planRegions.includes(region);
    const missed = ['chest', 'back', 'legs'].filter((r) => inPlan(r) && main[r] === 0 && (r !== 'legs' || main.glutes === 0));
    const upper = sum(UPPER, (r) => main[r]);
    const lower = sum(LOWER, (r) => main[r]);
    const label = { chest: 'chest', back: 'back', legs: 'leg' };
    if (missed.length) say('missed', 'warn', `No ${list(missed.map((r) => label[r]))} work logged in the last 2 weeks.`);
    else if (LOWER.some(inPlan) && lower * 3 < upper) say('balance', 'warn', 'Your lower body got less than a third of the work your upper body did in the last 2 weeks.');
    else if (UPPER.some(inPlan) && upper * 3 < lower) say('balance', 'warn', 'Your upper body got less than a third of the work your lower body did in the last 2 weeks.');
  }

  // 5. Last full week against the one before.
  const lastWeek = weekTotals(days, addDays(week, -7));
  const weekBefore = weekTotals(days, addDays(week, -14));
  if (lastWeek.volume > 0 && weekBefore.volume > 0) {
    const change = Math.round(((lastWeek.volume - weekBefore.volume) / weekBefore.volume) * 100);
    const kg = (n) => `${n.toLocaleString('en')} kg`;
    if (change >= 10) say('volume', 'good', `You lifted ${change}% more last week than the week before (${kg(lastWeek.volume)} against ${kg(weekBefore.volume)}).`);
    else if (change <= -20) say('volume', 'info', `You lifted ${-change}% less last week than the week before (${kg(lastWeek.volume)} against ${kg(weekBefore.volume)}).`);
  }

  // 6 and 7. Protein and water over the last 7 full days, when the diet was being logged.
  let logged = 0;
  let protein = 0;
  let waterLogged = 0;
  let water = 0;
  for (let i = 1; i <= 7; i++) {
    const diet = dietOf(days?.[addDays(today, -i)], meals);
    if (diet.eaten) {
      logged += 1;
      if (targets.protein && diet.protein >= targets.protein * 0.9) protein += 1;
    }
    if (diet.water > 0) {
      waterLogged += 1;
      if (targets.waterGlasses && diet.water >= targets.waterGlasses) water += 1;
    }
  }
  if (targets.protein && logged >= 3) say('protein', protein >= 5 ? 'good' : 'warn', `Protein target reached on ${protein} of the last 7 days.`);
  if (targets.waterGlasses && waterLogged >= 3 && (water <= 3 || water === 7)) say('water', water === 7 ? 'good' : 'warn', `Water target reached on ${water} of the last 7 days.`);

  // 8. Average weight, last 7 days against the 7 before.
  const now = averageWeight(body, addDays(today, -6), today);
  const then = averageWeight(body, addDays(today, -13), addDays(today, -7));
  if (now !== null && then !== null) {
    const change = round1(now - then);
    if (change !== 0) say('weight', goal && Math.sign(change) === goal ? 'good' : 'info', `Your average weight is ${change < 0 ? 'down' : 'up'} ${Math.abs(change)} kg on the week before.`);
  }

  return out.slice(0, max);
}
