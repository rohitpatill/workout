// What a set says about a person's strength, and what it predicts for another weight. Pure
// arithmetic with no imports, so it can be tested and simulated in Node.
//
// Two published ways of trading weight for reps are used side by side, because they err in
// opposite directions:
//   Epley (1985)      each rep is worth 1/30 of the weight, whatever the exercise.
//   Marzagao (2026)   fitted on 303,494 hard sets from a training app (arXiv 2603.17495):
//                     a rep is worth more on light weights (a lateral raise) than on heavy
//                     ones (a leg press).
// Their average is the best guess (`mid`); the smaller of the two is the careful guess
// (`low`), used before any larger jump.

const EXP = 0.85;
// The published curve breaks down near 2 kg, so it is held level below about 4 kg.
const perRep = (w) => Math.max(3.8, -2.55 + 4.58 * Math.log(Math.max(w, 1)));

const MODELS = [
  { max: (w, r) => w * (1 + r / 30), reps: (max, w) => 30 * (max / w - 1) },
  { max: (w, r) => w * (1 + (r - 1) ** EXP / perRep(w)), reps: (max, w) => (max <= w ? max / w : 1 + ((max / w - 1) * perRep(w)) ** (1 / EXP)) },
];

/** Estimated one-rep maximum behind a set. Only ever compared with another estimate. */
export const maxFrom = (w, r) => (w > 0 && r > 0 ? MODELS.reduce((sum, m) => sum + m.max(w, r), 0) / MODELS.length : 0);

/** How many reps to expect at weight `to` from someone who did `r` reps with `w`. */
export function repsAt(w, r, to) {
  if (!(w > 0) || !(to > 0)) return { mid: r, low: r };
  const all = MODELS.map((m) => Math.max(0, m.reps(m.max(w, r), to)));
  return { mid: all.reduce((a, b) => a + b, 0) / all.length, low: Math.min(...all) };
}

/** The heaviest weight, at least a step under `w`, that should allow about `reps` reps. */
export function lighterFor(w, r, reps, step) {
  let to = w - step;
  while (to > step && repsAt(w, Math.max(r, 1), to).mid < reps - 0.5) to -= step;
  return Math.max(Math.min(w, step), to);
}

/**
 * The step to move this exercise by. The plan's step is a guess about the gym; what the
 * person has really loaded says more. A smaller gap between two weights they use shows
 * finer steps exist, and half kilos on a whole-kilo step show dumbbells that go up in 2.5s.
 */
export function stepFrom(sessions, step) {
  const count = new Map();
  for (const s of sessions) for (const x of s.sets) if (x.w > 0) count.set(x.w, (count.get(x.w) ?? 0) + 1);
  const used = [...count].filter(([, n]) => n >= 2).map(([w]) => w).sort((a, b) => a - b);
  if (used.length < 2) return step;
  if (step % 1 === 0 && step < 2.5 && used.some((w) => w % 1 === 0.5) && used.every((w) => w % 2.5 === 0)) return 2.5;
  const gap = Math.min(...used.slice(1).map((w, i) => w - used[i]));
  return gap >= 0.5 && gap < step ? gap : step;
}

/**
 * Whether a set looks like a typing mistake: 500 for 50, 225 for 22.5, pounds for kilos, or
 * weight and reps swapped. It only answers for entries far outside what the person does;
 * a really strong day passes. Returns null, or { fix } with the likely intended set
 * (fix is null when there is no good guess).
 *   sessions  earlier sessions, newest first     start  heaviest suggested first weight
 *   top       top of the rep target, or null
 */
export function doubt(set, sessions, start, top) {
  const { w, r } = set;
  if (set.sure || !(w >= 0) || !(r > 0)) return null;
  const known = sessions.flatMap((s) => s.sets).filter((s) => s.w > 0 && s.r > 0);
  const usual = known.length ? Math.max(...known.map((s) => s.w)) : 0;
  const strongest = known.length ? Math.max(...known.map((s) => maxFrom(s.w, s.r))) : 0;
  const tooHeavy = (weight, reps) => (usual ? weight >= usual * 1.5 && weight - usual > 5 && maxFrom(weight, reps) > strongest * 1.6 : weight > Math.max(start, 5) * 4);
  // Someone strong can do 40 reps with a cautious first weight, so high reps are only
  // doubted against what the person has done before.
  const most = known.length ? Math.max(top ?? 0, ...known.map((s) => s.r)) : 0;
  const tooMany = (reps) => reps > 60 || (most > 0 && reps > 30 && reps >= most * 2.5);
  if (!tooHeavy(w, r) && !tooMany(r)) return null;
  const aim = usual || start;
  const near = (v) => aim > 0 && v >= aim * 0.7 && v <= aim * 1.3;
  const guesses = [
    { w: r, r: w },
    { w: w / 10, r },
    { w: Math.round(w / 2.2046 / 2.5) * 2.5, r },
    { w, r: Math.floor(r / 10) },
  ];
  const fix = guesses.find((g) => near(g.w) && g.r >= 1 && Number.isInteger(g.r) && !tooMany(g.r) && !tooHeavy(g.w, g.r));
  return { fix: fix ?? null };
}
