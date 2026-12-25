// The coach: what weight and reps to aim for today, and how to change them after each set.
// Fixed rules on logged numbers, no guessing by AI.
//
// Reps first, then weight. Adding reps and adding weight build muscle about equally
// (Plotkin 2022), and reps are the smaller, safer step. So a weight is kept until there are
// enough reps in hand for the next weight to land inside the rep target; how many that
// takes depends on how big the jump is for this weight (strength.js). 40 to 42.5 kg is
// earned at the top of the range, 5 to 6 kg needs a rep or two more.
//
// Between sessions a jump is one step, or up to 10% when every set was clearly easy (the
// ACSM's 2-10%). Within a session the next set follows from the set just done: up when it
// was two or more reps over, down to a weight that fits when it fell clearly short, and
// otherwise no change, because one rep either way is ordinary variation. Muscles tire from
// set to set, some people's faster than others', so the coach learns each person's own drop
// and allows for it before the next set falls out of the target.
//
// It also has to see what a set was. Lighter first sets are a warm-up, a single light
// session is a light day, a heavy day of another plan day is not a failure, one bad day is
// not lost strength, and an entry far outside the person's range is a typing mistake that
// must not steer anything.
import { stressOf } from '../exercise/exercise-meta.js';
import { limits } from '../generator/workout-generator.js';
import { PER_LABEL } from './loads.js';
import { loadFor } from './plan.js';
import { doubt, lighterFor, maxFrom, repsAt, stepFrom } from './strength.js';

const fmt = (n) => String(+n.toFixed(2));
const plus = (a, b) => +(a + b).toFixed(2);

// "8–10" -> [8, 10], "12" -> [12, 12], "near failure" -> null
export function repRange(reps) {
  const m = String(reps).match(/^(\d+)(?:\s*[–-]\s*(\d+))?/);
  return m ? [Number(m[1]), Number(m[2] ?? m[1])] : null;
}

// How far to bring the weight down after this many days without the exercise. Strength
// holds for about four weeks, two in older people (Bosquet 2013).
const BREAKS = [
  [90, 0.25],
  [28, 0.1],
  [14, 0],
];
const CAREFUL_BREAKS = [
  [90, 0.3],
  [28, 0.2],
  [14, 0.1],
];
const daysBetween = (from, to) => Math.round((Date.parse(`${to}T00:00Z`) - Date.parse(`${from}T00:00Z`)) / 86400000);

const MAX_JUMP = 0.1; // between sessions
const MAX_JUMP_TODAY = 0.2; // from one set to the next
const PATIENCE = 4; // sessions in a row at the target that always earn the next weight
const EXTRA_REPS = 5; // never ask for more than this over the target before going up
// A weight done for every set shows more than its reps: later sets are done tired.
const TIRED = 0.05;

const believed = (s) => s.w != null && !s.odd;

/**
 * The working part of a session: the heaviest weight that was really managed, and the sets
 * done with it. Managed means it opened the session, was done twice, or reached the top of
 * the target; one low set at a new weight is a try, not a level. Lighter warm-up sets
 * before it and lighter sets after it are left out.
 */
export function working(sets, [lo, hi] = [1, 1]) {
  const known = sets.filter(believed);
  if (!known.length) return null;
  const heaviest = (list) => Math.max(...list.map((s) => s.w));
  const often = (s) => known.filter((x) => x.w === s.w && x.r >= lo).length >= 2;
  const solid = known.filter((s) => s.r != null && (s === known[0] || s.r >= hi || often(s)));
  const managed = [lo, lo - 1].map((least) => solid.filter((s) => s.r >= least)).find((l) => l.length);
  const strongest = () => known.reduce((a, b) => (maxFrom(b.w, b.r ?? 1) > maxFrom(a.w, a.r ?? 1) ? b : a)).w;
  const w = managed ? heaviest(managed) : known.some((s) => s.r != null) ? strongest() : heaviest(known);
  return { w, sets: known.filter((s) => s.w === w), done: known.length };
}

// Short label for lists, for example "14–18 kg each hand".
export function loadLabel(exId, last, reps) {
  const load = loadFor(exId);
  if (!load?.kg) return '';
  const w = working(last?.sets ?? [], repRange(reps) ?? undefined)?.w;
  if (w != null) return `last ${fmt(w)} kg`;
  return `${fmt(load.kg[0])}–${fmt(load.kg[1])} ${PER_LABEL[load.per]}`;
}

/** Whether a set just entered looks like a typing mistake; see doubt() in strength.js. */
export function checkSet(exId, item, sessions, set) {
  const load = loadFor(exId);
  return load?.kg ? doubt(set, trusted(sessions), load.kg[1], repRange(item.reps)?.[1]) : null;
}

/** Whether this exercise must be built up slowly by this person: health, age or an injury. */
export const needsCare = (exId, answers, injuries = answers?.injuries ?? []) => (!!answers && limits(answers).gentle) || injuries.some((i) => stressOf(exId).includes(i.area));

// Earlier sessions without the entries that look like mistakes. A set is judged against
// the other sets around it, so one wrong number cannot vouch for itself.
function trusted(sessions) {
  const all = (sessions ?? []).map((s) => ({ date: s.date, sets: s.sets.filter(believed) }));
  return all
    .map((s) => ({
      ...s,
      sets: s.sets.filter((x) => {
        const others = all.flatMap((o) => o.sets.filter((y) => y !== x && y.w !== x.w));
        return others.length < 2 || !doubt(x, [{ sets: others }], 0, null);
      }),
    }))
    .filter((s) => s.sets.length);
}

// Bodyweight and timed exercises: there is no weight to change, so reps carry the progress.
function withoutWeight(load, item, sessions, saved, rows, grow) {
  const range = repRange(item.reps);
  const last = sessions?.[0]?.sets.filter((s) => s.r != null) ?? [];
  const note = load.note ?? '';
  const sets = Array.from({ length: rows }, (_, i) => ({ w: '', r: last.length ? last[Math.min(i, last.length - 1)].r : '', hint: '' }));
  if (!grow || !range || !last.length) return { header: note, sets };
  const [lo, hi] = range;
  const secs = /sec/.test(item.reps);
  const word = secs ? 'seconds' : 'reps';
  let header = '';
  if (last.length >= item.sets && last.every((s) => s.r >= hi)) header = `You reached ${hi} ${word} on every set. ${secs ? 'Add 5 seconds, or make it harder.' : 'Add 1 or 2 reps to each set, or make it harder.'}`;
  else if (last.some((s) => s.r < lo)) header = `Aim for ${lo} ${word} on every set. Fewer is fine if your form goes.`;
  else header = `Try to add ${secs ? 'a few seconds' : 'a rep'} to each set.`;
  sets.forEach((s, i) => {
    const prev = saved.slice(0, i).filter((x) => x?.done && x.r != null).at(-1);
    if (prev && prev.r < lo) s.hint = `Fewer than ${lo}. Rest a little longer before this set.`;
  });
  return { header: note ? `${header} ${note}` : header, sets };
}

/**
 * What to load and aim for today.
 *   sessions  earlier sessions of the exercise, newest first ([{ date, sets }]); about eight
 *   saved     the sets already recorded today
 *   today     today's date key, to notice a long break
 *   careful   true for someone who must build up slowly (health, age, or an injury this
 *             exercise loads): single steps only, and never pushed back up to a weight
 *   grow      for exercises without a weight: whether more reps is the aim (not a stretch)
 * Returns { header, sets: [{ w, r, hint }] }: w is the suggested weight for that set as a
 * string (a single number, or a range on the very first session), r the reps to aim for at
 * that weight ('' when there is nothing to go on), and hint explains a change.
 */
export function coach(exId, item, sessions, saved, rows, today, { careful = false, grow = false } = {}) {
  const load = loadFor(exId);
  if (!load) return { header: '', sets: [] };
  if (!load.kg) return withoutWeight(load, item, sessions, saved, rows, grow);

  const past = trusted(sessions);
  const range = repRange(item.reps);
  const [lo, hi] = range ?? [0, Infinity];
  // Where the next weight may land. A target of one number accepts one rep under it.
  const land = lo < hi ? lo : lo - 1;
  const unit = PER_LABEL[load.per];
  const step = stepFrom(past, load.step);
  const rules = { lo, hi, land, step, careful, hold: !!load.hold, range };

  const plan = past.length ? nextSession(past, item, rules, today) : null;
  const base = plan?.w ?? null;
  let header = plan
    ? plan.say(unit)
    : `First session: start with ${fmt(load.kg[0])}–${fmt(load.kg[1])} ${unit}. Pick a weight that leaves about 3 reps in reserve.`;
  if (load.note) header += ` ${load.note}`;

  const sets = [];
  for (let i = 0; i < rows; i++) {
    const before = saved.slice(0, i).filter((s) => s?.done && believed(s) && !doubt(s, past, load.kg[1], range?.[1]));
    let next = before.length ? nextSet(before, base, rules, tiringOf(before, past)) : { w: base };
    // A suggestion made for an earlier open set carries on to the sets after it.
    if (saved[i - 1] && !saved[i - 1].done && sets[i - 1]) next = { w: sets[i - 1].num, r: sets[i - 1].aim };
    else if (i > 0 && !saved[i - 1]) next = { w: sets[i - 1].num, r: sets[i - 1].aim };
    const w = next.w == null ? `${fmt(load.kg[0])}–${fmt(load.kg[1])}` : fmt(next.w);
    // Last time's reps only carry over at last time's weight. At a new weight, or after a
    // break, the aim is the bottom of the range.
    const then = plan?.then[Math.min(i, plan.then.length - 1)];
    let r = '';
    if (next.r != null) r = next.r;
    else if (range && then) r = plan.rested || next.w !== then.w ? lo : then.r != null ? Math.min(then.r, Math.max(hi, plan.need ?? 0)) : '';
    else if (range && before.length) r = lo;
    sets.push({ w, r, hint: next.hint ?? '', num: next.w, aim: next.r });
  }
  return { header, sets: sets.map(({ w, r, hint }) => ({ w, r, hint })) };
}

// ---------- from the last sessions to today ----------

function nextSession(past, item, rules, today) {
  const { lo, hi, land, step, careful, hold, range } = rules;
  const view = past.map((s) => ({ date: s.date, ...working(s.sets, range ?? undefined) }));
  const best = (v) => Math.max(...v.sets.map((s) => s.r ?? 0));
  const short = (v) => !!range && v.sets.some((s) => s.r != null && s.r < lo);
  const veryShort = (v) => !!range && v.sets[0].r != null && v.sets[0].r < lo - 1;
  const gap = today ? daysBetween(view[0].date, today) : 0;
  const cut = (careful ? CAREFUL_BREAKS : BREAKS).find(([days]) => gap >= days);
  const result = (w, say, more = {}) => ({ w, say, then: more.from?.sets ?? view[0].sets, ...more });

  let last = view[0];
  let lead = '';
  const recent = view.slice(1, 4).filter((v) => daysBetween(v.date, view[0].date) <= 21);
  if (range && last.sets[0].r != null) {
    // The same exercise done heavy on one day and light on another: go by the day whose
    // reps match today's target.
    const fits = recent.find((v) => best(v) >= lo - 1 && best(v) <= hi + 2);
    const heavyDay = best(last) < lo - 2 && fits && fits.w < last.w;
    const lightReps = best(last) > hi + 2 && fits && fits.w > last.w;
    if (heavyDay || lightReps) last = fits;
    else if (!careful && !hold && recent[0] && last.w <= recent[0].w * 0.85 && recent[0].w - last.w > step && !short(recent[0]) && !short(last)) {
      // One clearly lighter session after a good one is a light day, not a new level. Two
      // in a row are taken at their word.
      lead = `Last time was a light day (${fmt(last.w)} kg). `;
      last = recent[0];
    }
  }
  const w0 = last.w;
  const at = view.indexOf(last);
  const earlier = view[at + 1];
  const sameBefore = earlier?.w === w0;
  const down = (by) => Math.max(Math.min(w0, step), plus(w0, -by));

  if (cut) {
    const w = cut[1] ? down(Math.ceil((w0 * cut[1]) / step) * step) : w0;
    return result(w, (unit) => `It has been ${gap} days since you did this. ${w < w0 ? 'Ease back in' : 'Start again'} with ${fmt(w)} ${unit} and build up from there.`, { rested: true });
  }

  if (short(last)) {
    const badDay = veryShort(last) && sameBefore && !short(earlier) && !hold;
    // One rep short is an ordinary off day. Clearly short, or short twice, is too heavy.
    const heavy = !badDay && (veryShort(last) || (last.sets[0].r < lo && sameBefore && earlier.sets[0].r != null && earlier.sets[0].r < lo));
    const w = !heavy ? w0 : veryShort(last) ? lighterFor(w0, last.sets[0].r, lo, step) : down(step);
    return result(
      w,
      (unit) =>
        badDay
          ? `Last time was below your usual at ${fmt(w0)} ${unit}, which happens. Try it once more; if the first set falls short again, go lighter.`
          : `Some sets fell short of ${lo} reps last time. ${w < w0 ? 'Use' : 'Stay at'} ${fmt(w)} ${unit} and aim for ${lo} or more on every set.`,
      { from: last },
    );
  }

  if (hold) return result(w0, (unit) => `Last time: ${fmt(w0)} ${unit}.`, { from: last });

  // Reps to reach on every set before the next weight lands inside the target.
  const next = plus(w0, step);
  const failed = view.slice(at + 1).some((v) => v.w >= next && v.w <= next + step / 2 && veryShort(v)) || (at > 0 && view[0].w >= next && view[0].w <= next + step / 2 && veryShort(view[0]));
  const needed = (credit) => {
    let n = hi;
    if (w0 > 0) while (n < hi + EXTRA_REPS && repsAt(w0, n * (1 + TIRED * (Math.max(item.sets, 1) - 1)) + credit, next).mid < land - 0.5 + (failed ? 1 : 0)) n++;
    return n;
  };
  // All planned sets done, nearly all of them at this weight, each with at least n reps.
  const reached = (v, n) => !!range && v?.w >= w0 && v.done >= item.sets && v.sets.length >= Math.max(1, item.sets - 1) && v.sets.every((s) => s.r != null && s.r >= n);
  // Many people stop at the target although they could do more. Doing it again and again
  // shows that too: each session in a row at the target is worth one more rep.
  let streak = 0;
  while (streak < PATIENCE && reached(view[at + streak], hi) && view[at + streak].w === w0) streak++;
  const need = range ? needed(0) : null;

  if (streak && (streak === PATIENCE || reached(last, needed(streak - 1)))) {
    const least = Math.min(...last.sets.map((s) => s.r));
    let w = next;
    if (!careful && least >= hi + 2) while (plus(w, step) <= w0 * (1 + MAX_JUMP) && repsAt(w0, least, plus(w, step)).low >= hi) w = plus(w, step);
    return result(w, (unit) => `${lead}You reached ${least > hi ? 'more than ' : ''}${hi} reps on every set${lead ? ` at ${fmt(w0)} kg` : streak > 1 ? ` ${['', '', 'two', 'three', 'four'][streak]} sessions in a row` : ' last time'}. Go up to ${fmt(w)} ${unit}.`, { from: last });
  }
  if (streak) {
    const jump = Math.round((step / w0) * 100);
    return result(
      w0,
      (unit) => `${lead}You reached ${hi} reps on every set. ${need > hi ? `The next weight is a big jump (${jump}% more), so stay at ${fmt(w0)} ${unit} and aim for ${need} on every set.` : `Do it once more with ${fmt(w0)} ${unit}, then go up.`}`,
      { from: last, need },
    );
  }
  // The same numbers for a long time: the weight is right, the effort or rest is not.
  const total = (v) => v.sets.reduce((sum, s) => sum + (s.r ?? 0), 0);
  const stuck = view.slice(at, at + 5);
  const stalled = stuck.length === 5 && stuck.every((v) => v.w === w0) && total(stuck[0]) <= total(stuck[4]);
  return result(
    w0,
    (unit) =>
      stalled
        ? `${lead}You have done about the same at ${fmt(w0)} ${unit} for five sessions. Rest a full 2 to 3 minutes between sets today and push for one more rep on the first set.`
        : `${lead}${lead ? 'Your usual weight is' : 'Same weight as last time:'} ${fmt(w0)} ${unit}. Try to add a rep to each set.`,
    { from: last },
  );
}

// ---------- from the set just done to the next one ----------

// How many reps this person loses from one set to the next at the same weight: today's sets
// if there are two, together with what earlier sessions showed.
const losses = (sets) => sets.slice(1).flatMap((s, i) => (s.w === sets[i].w && s.r != null && sets[i].r != null ? [sets[i].r - s.r] : []));
const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;
function tiringOf(before, past) {
  const usual = past.slice(0, 4).flatMap((s) => losses(s.sets));
  const now = losses(before);
  const seen = [now.length ? now.at(-1) : null, usual.length ? mean(usual) : null].filter((x) => x != null);
  return seen.length ? Math.min(4, Math.max(0, mean(seen))) : 0;
}

function nextSet(before, base, { lo, hi, land, step, careful, hold, range }, tiring) {
  const prev = before.at(-1);
  const n = before.length;
  const w = prev.w;
  const kg = fmt(w);
  const did = `${prev.r} reps with ${kg} kg`;
  if (prev.r == null || !range) return { w };

  if (prev.r < lo - 1) {
    const to = lighterFor(w, Math.max(1, prev.r - tiring / 2), lo, step);
    return { w: to, hint: to < w ? `${did} fell short of ${lo}. Take ${fmt(to)} kg, which should fit.` : `${did} fell short of ${lo}. Stay at ${kg} kg and rest longer.` };
  }
  if (hold) {
    if (base != null && w > base * MAX_JUMP + base) return { w: base, hint: `${kg} kg is well above your usual ${fmt(base)} kg. This lift loads your back, so go back to ${fmt(base)} kg.` };
    return { w, hint: `Keep ${kg} kg for every set today.` };
  }
  // The first set was far below the usual weight: a warm-up set, so go on to the real one.
  if (!careful && n === 1 && base != null && w <= base * 0.9 && base - w >= step) {
    return { w: base, hint: `${kg} kg was a light set. Your working weight is ${fmt(base)} kg. Tired or sore today? Stay at ${kg} kg.` };
  }
  // Reps fall from set to set as the muscle tires. When the next set would drop out of the
  // target at this weight, go down before it happens instead of after.
  const expected = prev.r - tiring;
  if (prev.r < hi && expected < lo - 1) {
    const to = lighterFor(w, expected, lo, step);
    if (to < w && repsAt(w, expected, to).mid <= hi + 1) return { w: to, hint: `Your reps drop from set to set. Take ${fmt(to)} kg to stay at ${lo} or more.` };
  }
  if (prev.r < lo) return { w, hint: `One rep short, which is normal. Stay at ${kg} kg.` };
  if (prev.r < hi + 2) return { w, hint: `On target. Stay at ${kg} kg.` };

  // Clearly easy: go up, as far as the reps allow and never to a weight that failed today.
  const failed = Math.min(Infinity, ...before.filter((s) => s.r != null && s.r < lo - 1).map((s) => s.w));
  const next = plus(w, step);
  if (next < failed && (w <= 0 || repsAt(w, prev.r - tiring, next).mid >= land - 0.5)) {
    let to = next;
    while (w > 0 && !careful && plus(to, step) <= w * (1 + MAX_JUMP_TODAY) && plus(to, step) < failed && repsAt(w, prev.r - tiring, plus(to, step)).low >= hi) to = plus(to, step);
    return { w: to, hint: `${did} was easy. Go up to ${fmt(to)} kg.` };
  }
  return { w, r: Math.max(hi, prev.r - 1), hint: next < failed ? `${did} was easy, but ${fmt(next)} kg is a big jump. Stay at ${kg} kg and do ${Math.max(hi, prev.r - 1)} or more.` : `Good. Stay at ${kg} kg; ${fmt(next)} kg was too heavy today.` };
}
