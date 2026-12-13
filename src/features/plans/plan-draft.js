// Pure helpers for editing a plan: no screen and no storage, so they are easy to test.
// A plan's shape is documented in supabase/migrations/0003_plans.sql.
import { EXERCISES } from '../exercise/exercises.js';
import { GROUPS } from '../exercise/exercise-meta.js';
import { LOADS } from '../workout/loads.js';

export const WEEK = [[1, 'Mon'], [2, 'Tue'], [3, 'Wed'], [4, 'Thu'], [5, 'Fri'], [6, 'Sat'], [0, 'Sun']];
export const REST_CHOICES = [0, 30, 45, 60, 75, 90, 120, 150, 180];

const MOBILITY = GROUPS.find((g) => g[0] === 'mobility')[2];
const groupOf = (exId) => GROUPS.find((g) => g[2].includes(exId));
export const unitOf = (exId) => EXERCISES[exId]?.unit ?? 'kg';

export const emptyPlan = () => ({
  version: 1,
  warmup: MOBILITY.map((ex) => ({ ex, sets: 1, reps: '10', rest: 0 })),
  days: [],
  notes: [],
  loads: {},
});

// A sensible starting prescription for an exercise that was just added.
export function newItem(exId) {
  if (MOBILITY.includes(exId)) return { ex: exId, sets: 1, reps: '10', rest: 0 };
  const unit = unitOf(exId);
  if (unit === 'sec') return { ex: exId, sets: 3, reps: '30 sec', rest: 45 };
  if (unit === 'min') return { ex: exId, sets: 1, reps: '15 min', rest: 0 };
  if (unit === 'reps') return { ex: exId, sets: 3, reps: '10–15', rest: 60 };
  return { ex: exId, sets: 3, reps: '10–12', rest: 75 };
}

// "8–10" -> { from: 8, to: 10, suffix: '' }, "30 sec each side" -> { from: 30, to: 30, suffix: ' sec each side' },
// "near failure" -> { from: null, to: null, suffix: 'near failure' }
export function parseReps(text) {
  const m = String(text).match(/^(\d+)(?:\s*[–-]\s*(\d+))?(.*)$/);
  if (!m) return { from: null, to: null, suffix: String(text) };
  return { from: Number(m[1]), to: Number(m[2] ?? m[1]), suffix: m[3] };
}

export function formatReps({ from, to, suffix }, exId) {
  if (from === null || from === undefined || Number.isNaN(from)) return suffix || '10';
  // Text with no numbers (such as "near failure") is replaced once numbers are given.
  const tail = /\d/.test(suffix) || /^\s/.test(suffix) || suffix === '' ? suffix : '';
  const unit = unitOf(exId);
  const unitTail = tail || (unit === 'sec' ? ' sec' : unit === 'min' ? ' min' : '');
  return `${from}${to && to !== from ? `–${to}` : ''}${unitTail}`;
}

/** "Chest, shoulders, arms" from the exercises in a day. */
export function focusOf(items) {
  const names = [];
  for (const item of items) {
    const g = groupOf(item.ex);
    if (g && g[0] !== 'mobility' && !names.includes(g[1])) names.push(g[1]);
  }
  return names.length ? names.join(', ') : 'Workout';
}

/** The starting-weight entry for an exercise in this plan, if it uses weights. */
export const loadOf = (plan, exId) => plan.loads?.[exId] ?? LOADS[exId] ?? null;

/** Makes the plan self-contained and tidy before it is saved. Returns a new object. */
export function finalise(plan) {
  const days = WEEK.map(([dow]) => plan.days.find((d) => d.dow === dow))
    .filter((d) => d && d.items.length)
    .map((d) => ({ ...d, name: d.name.trim() || 'Workout', focus: d.focus.trim() || focusOf(d.items) }));
  const used = new Set([...plan.warmup, ...days.flatMap((d) => d.items)].map((i) => i.ex));
  const loads = {};
  for (const ex of used) {
    const load = loadOf(plan, ex);
    if (load) loads[ex] = load;
  }
  return { version: 1, warmup: plan.warmup, days, notes: plan.notes ?? [], loads };
}

/** A message describing what is wrong with the plan, or '' if it can be saved. */
export function problem(name, plan) {
  if (!name.trim()) return 'Give the plan a name.';
  if (name.trim().length > 60) return 'The name is too long (60 characters at most).';
  if (!plan.days.some((d) => d.items.length)) return 'Add at least one exercise to at least one day.';
  for (const d of plan.days)
    for (const i of d.items) {
      if (!(i.sets >= 1 && i.sets <= 10)) return `${EXERCISES[i.ex].name}: sets must be between 1 and 10.`;
      const load = plan.loads?.[i.ex];
      if (load?.kg && !(load.kg[0] >= 0 && load.kg[1] >= load.kg[0] && load.kg[1] <= 500)) return `${EXERCISES[i.ex].name}: check the starting weight range.`;
    }
  return '';
}
