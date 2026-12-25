// Numbers for the stats screen, worked out from the day logs. Pure functions: they take
// the logs ({ 'YYYY-MM-DD': { sets: { exId: [{ w, r, done }] } } }) and return plain data,
// so they can be tested in Node without a browser (scripts/check-analytics.mjs).
//
// Only sets ticked as done count. A set's volume is weight x reps, counted only when both
// were entered; bodyweight and timed sets add to the set count but not to the volume.
// A set marked `odd` looks like a typing mistake the person has not checked yet: it counts
// as a set done, but its numbers are left out of the volume and can never be a best.

const pad = (n) => String(n).padStart(2, '0');
export const toKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const key = toKey;
export const parseKey = (k) => {
  const [y, m, d] = k.split('-').map(Number);
  return new Date(y, m - 1, d);
};
const parse = parseKey;

/** The Monday of the week a date falls in, as a date key. */
export function weekOf(dateKey) {
  const d = parse(dateKey);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return key(d);
}

export const doneSets = (log) => Object.entries(log?.sets ?? {}).flatMap(([ex, sets]) => (sets ?? []).filter((s) => s?.done).map((s) => (s.odd ? { ex, w: 0, r: 0 } : { ex, w: Number(s.w) || 0, r: Number(s.r) || 0 })));

/** One record per day that has at least one done set, oldest first. */
export function sessions(days) {
  return Object.keys(days ?? {})
    .sort()
    .map((date) => {
      const sets = doneSets(days[date]);
      return { date, sets: sets.length, volume: sets.reduce((sum, s) => sum + s.w * s.r, 0), exercises: new Set(sets.map((s) => s.ex)).size };
    })
    .filter((s) => s.sets > 0);
}

/** The last `count` weeks ending with the week of `today`, oldest first. */
export function weekly(days, today, count = 8) {
  const out = [];
  const start = parse(weekOf(today));
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(start);
    d.setDate(d.getDate() - i * 7);
    out.push({ week: key(d), sessions: 0, sets: 0, volume: 0 });
  }
  const byWeek = Object.fromEntries(out.map((w) => [w.week, w]));
  for (const s of sessions(days)) {
    const w = byWeek[weekOf(s.date)];
    if (!w) continue;
    w.sessions += 1;
    w.sets += s.sets;
    w.volume += s.volume;
  }
  for (const w of out) w.volume = Math.round(w.volume);
  return out;
}

/**
 * How many workouts make a week count as on plan: all of them, but plans of four or more
 * days forgive one missed day.
 */
export const weekGoal = (planned) => Math.max(1, planned >= 4 ? planned - 1 : planned || 1);

/**
 * Headline numbers. `planned` is the number of training days in the plan; a week counts
 * toward the streak when it reaches weekGoal(planned) sessions. The current week is counted
 * once it is complete and is never held against the streak while it is still running.
 */
export function summary(days, today, planned) {
  const all = sessions(days);
  const thisWeek = weekOf(today);
  const perWeek = {};
  for (const s of all) perWeek[weekOf(s.date)] = (perWeek[weekOf(s.date)] ?? 0) + 1;
  const target = weekGoal(planned);

  let streak = 0;
  const cursor = parse(thisWeek);
  if ((perWeek[thisWeek] ?? 0) >= target) streak += 1;
  for (;;) {
    cursor.setDate(cursor.getDate() - 7);
    if ((perWeek[key(cursor)] ?? 0) >= target) streak += 1;
    else break;
  }

  // Average over the four weeks before this one, or fewer if training started later.
  const first = all[0] ? parse(weekOf(all[0].date)) : null;
  let weeks = 0;
  let total = 0;
  const back = parse(thisWeek);
  for (let i = 0; i < 4; i++) {
    back.setDate(back.getDate() - 7);
    if (!first || back < first) break;
    weeks += 1;
    total += perWeek[key(back)] ?? 0;
  }

  return {
    workouts: all.length,
    sets: all.reduce((sum, s) => sum + s.sets, 0),
    volume: Math.round(all.reduce((sum, s) => sum + s.volume, 0)),
    thisWeek: perWeek[thisWeek] ?? 0,
    perWeek: weeks ? +(total / weeks).toFixed(1) : null,
    streak,
    since: all[0]?.date ?? null,
  };
}

/** Done sets per group between two date keys (inclusive). `groups` is [[id, title, [exIds]]]. */
export function setsByGroup(days, from, to, groups) {
  const groupOf = {};
  for (const [id, , ids] of groups) for (const ex of ids) groupOf[ex] = id;
  const count = Object.fromEntries(groups.map(([id]) => [id, 0]));
  for (const [date, log] of Object.entries(days ?? {})) {
    if (date < from || date > to) continue;
    for (const s of doneSets(log)) if (groupOf[s.ex]) count[groupOf[s.ex]] += 1;
  }
  return groups.map(([id, title]) => ({ id, title, sets: count[id] })).filter((g) => g.sets > 0);
}

/**
 * One point per session of an exercise, oldest first. `measure` says what a point's value
 * is: 'kg' the heaviest done set, or 'reps' the most reps in one set when no weight was
 * ever entered (bodyweight and timed work).
 */
export function exerciseHistory(days, exId) {
  const points = [];
  for (const date of Object.keys(days ?? {}).sort()) {
    const sets = (days[date].sets?.[exId] ?? []).filter((s) => s?.done && !s.odd).map((s) => ({ w: Number(s.w) || 0, r: Number(s.r) || 0 }));
    if (!sets.length) continue;
    const top = sets.reduce((best, s) => (s.w > best.w || (s.w === best.w && s.r > best.r) ? s : best), sets[0]);
    points.push({ date, sets: sets.length, topW: top.w, topR: top.r, bestReps: Math.max(...sets.map((s) => s.r)), volume: sets.reduce((sum, s) => sum + s.w * s.r, 0) });
  }
  const measure = points.some((p) => p.topW > 0) ? 'kg' : 'reps';
  const value = (p) => (measure === 'kg' ? p.topW : p.bestReps);
  return { measure, points: points.map((p) => ({ ...p, value: value(p) })) };
}

/** Every exercise with at least one done set, most sessions first. */
export function exercisesLogged(days) {
  const count = {};
  for (const log of Object.values(days ?? {})) for (const ex of new Set(doneSets(log).map((s) => s.ex))) count[ex] = (count[ex] ?? 0) + 1;
  return Object.entries(count)
    .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
    .map(([ex, n]) => ({ ex, sessions: n }));
}

/** Whether a session beats another: more weight, or more reps with the same weight. */
export const beats = (p, best) => p.value > best.value || (p.topW > 0 && p.topW === best.topW && best.topR > 0 && p.topR > best.topR);
/** The best of some sessions, or null. */
export const bestOf = (points) => points.reduce((best, p) => (!best || beats(p, best) ? p : best), null);

/**
 * Personal bests set on or after `since`: a session that beat every earlier session of
 * that exercise. The first session of an exercise is not a best. Newest first.
 */
export function recentBests(days, since) {
  const out = [];
  for (const { ex } of exercisesLogged(days)) {
    const { measure, points } = exerciseHistory(days, ex);
    let best = null;
    let latest = null;
    for (const p of points) {
      if (best && !beats(p, best)) continue;
      if (best && p.date >= since) latest = { ex, date: p.date, value: p.value, before: best.value, measure, topR: p.topR, beforeR: best.topR };
      best = p;
    }
    if (latest) out.push(latest);
  }
  return out.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}
