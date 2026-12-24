// Weight suggestions: what to load today, and whether to go up, stay or drop after each set.
// The method is double progression: keep one weight until every set reaches the top of the
// rep range, then add the smallest jump. A target of one number ("10") has no range to climb,
// so it has to be reached in two sessions before the weight goes up. After a break the
// weight is held or brought down, never raised.
import { PER_LABEL } from './loads.js';
import { loadFor } from './plan.js';

const fmt = (n) => String(+n.toFixed(2));

// "8–10" -> [8, 10], "12" -> [12, 12], "near failure" -> null
export function repRange(reps) {
  const m = String(reps).match(/^(\d+)(?:\s*[–-]\s*(\d+))?/);
  return m ? [Number(m[1]), Number(m[2] ?? m[1])] : null;
}

// Short label for lists, for example "14–18 kg each hand".
export function loadLabel(exId, last) {
  const load = loadFor(exId);
  if (!load?.kg) return '';
  const w = last?.sets.find((s) => s.w != null)?.w;
  if (w != null) return `last ${fmt(w)} kg`;
  return `${fmt(load.kg[0])}–${fmt(load.kg[1])} ${PER_LABEL[load.per]}`;
}

// How far to bring the weight down after this many days without the exercise.
const BREAKS = [
  [90, 0.25],
  [28, 0.1],
  [14, 0],
];
const daysBetween = (from, to) => Math.round((Date.parse(`${to}T00:00Z`) - Date.parse(`${from}T00:00Z`)) / 86400000);

/**
 * What to load and aim for today.
 *   sessions  earlier sessions of the exercise, newest first ([{ date, sets }]); two are enough
 *   saved     the sets already recorded today
 *   today     today's date key, to notice a long break
 * Returns { header, sets: [{ w, r, hint }] }: w is the suggested weight for that set as a
 * string (a single number, or a range on the very first session), r the reps to aim for at
 * that weight ('' when there is nothing to go on), and hint explains a change.
 */
export function coach(exId, item, sessions, saved, rows, today) {
  const load = loadFor(exId);
  if (!load) return { header: '', sets: [] };
  if (!load.kg) return { header: load.note ?? '', sets: Array.from({ length: rows }, () => ({ w: '', r: '', hint: '' })) };

  const range = repRange(item.reps);
  const [lo, hi] = range ?? [0, Infinity];
  const unit = PER_LABEL[load.per];
  const step = load.step;
  const lower = (w, by) => Math.max(Math.min(w, step), w - by);
  const [last, earlier] = (sessions ?? []).map((s) => s.sets.filter((x) => x.w != null));
  const gap = last?.length && today ? daysBetween(sessions[0].date, today) : 0;
  const cut = BREAKS.find(([days]) => gap >= days);
  // Every planned set done at the working weight or more, each with at least `reps` reps.
  const reached = (sets, w, reps) => !!range && sets?.length >= item.sets && sets.every((s) => s.w >= w && s.r != null && s.r >= reps);
  let base;
  let header;

  if (!last?.length) {
    base = `${fmt(load.kg[0])}–${fmt(load.kg[1])}`;
    header = `First session: start with ${base} ${unit}. Pick a weight that leaves about 3 reps in reserve.`;
  } else {
    const w0 = last[0].w;
    const first = last[0].r;
    const sameBefore = earlier?.[0]?.w === w0;
    if (cut) {
      base = fmt(cut[1] ? lower(w0, Math.ceil((w0 * cut[1]) / step) * step) : w0);
      header = `It has been ${gap} days since you did this. ${Number(base) < w0 ? 'Ease back in' : 'Start again'} with ${base} ${unit} and build up from there.`;
    } else if (load.hold) {
      base = fmt(w0);
      header = `Last time: ${base} ${unit}.`;
    } else if (reached(last, w0, hi)) {
      const ready = lo < hi || reached(last, w0, hi + 2) || (sameBefore && reached(earlier, w0, hi));
      base = fmt(ready ? w0 + step : w0);
      header = ready ? `You reached ${hi} reps on every set${lo < hi || !sameBefore ? ' last time' : ' two sessions in a row'}. Go up to ${base} ${unit}.` : `You reached ${hi} reps on every set. Do it once more with ${base} ${unit}, then go up.`;
    } else if (range && last.some((s) => s.r != null && s.r < lo)) {
      // One rep short is an ordinary off day. Clearly short, or short twice, is too heavy.
      const tooHeavy = first != null && (first < lo - 1 || (first < lo && sameBefore && earlier[0].r != null && earlier[0].r < lo));
      base = fmt(tooHeavy ? lower(w0, step) : w0);
      header = `Some sets fell short of ${lo} reps last time. ${tooHeavy ? 'Use' : 'Stay at'} ${base} ${unit} and aim for ${lo} or more on every set.`;
    } else {
      base = fmt(w0);
      header = `Same weight as last time: ${base} ${unit}. Try to add a rep to each set.`;
    }
  }
  if (load.note) header += ` ${load.note}`;

  const sets = [];
  for (let i = 0; i < rows; i++) {
    const prev = saved[i - 1];
    let w = i === 0 ? base : (sets[i - 1].w ?? base);
    let hint = '';
    if (prev?.done && prev.w != null) {
      w = fmt(prev.w);
      if (load.hold) {
        hint = `Keep ${w} kg for every set today.`;
      } else if (range && prev.r != null) {
        if (prev.r >= hi + 2) {
          w = fmt(prev.w + step);
          hint = `Set ${i} was easy (${prev.r} reps). Go up to ${w} kg.`;
        } else if (prev.r < lo - 1) {
          w = fmt(lower(prev.w, step));
          hint = `Set ${i} fell short (${prev.r} reps). ${Number(w) < prev.w ? 'Drop to' : 'Stay at'} ${w} kg.`;
        } else if (prev.r < lo) {
          hint = `Set ${i} was one rep short. Stay at ${w} kg.`;
        } else {
          hint = `Set ${i} was on target. Stay at ${w} kg.`;
        }
      }
    }
    // Last time's reps only carry over at last time's weight. At a new weight, or after a
    // break, the aim is the bottom of the range.
    const then = last?.[Math.min(i, last.length - 1)];
    let r = '';
    if (range && then) r = cut || Number(w) !== then.w ? lo : then.r != null ? Math.min(then.r, hi) : '';
    sets.push({ w, r, hint });
  }
  return { header, sets };
}
