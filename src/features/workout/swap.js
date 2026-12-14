// Swapping one exercise for another on the day, for when a machine is taken or a movement
// does not feel right. This file only works out what the choices are; it reads nothing
// from the app's stored data, so scripts/check-swap.mjs can test it.
import { EXERCISES } from '../exercise/exercises.js';
import { exercisesWithRole, stressOf, traitsOf } from '../exercise/exercise-meta.js';
import { AREA_NAME, FALLBACK, usable } from '../generator/workout-generator.js';

const unitOf = (id) => EXERCISES[id]?.unit ?? 'kg';
// A set of 8–10 reps can be done with a weight or with bodyweight, but not as a timed hold.
const sameKind = (a, b) => a === b || (['kg', 'reps'].includes(a) && ['kg', 'reps'].includes(b));

/**
 * Up to `max` exercises that can stand in for exId, best first: the same movement before a
 * neighbouring one, and one that leaves a troubled area alone before one that loads it.
 *   answers:  the person's onboarding answers, if they have any. With them, only what the
 *             plan generator itself would allow is offered (equipment, injuries, health).
 *   injuries: areas to be careful with, [{ area }]. Defaults to the ones in the answers.
 *   taken:    exercises already in today's session.
 * Returns [{ id, caution }]; caution is '' or a short warning to show beside the choice.
 */
export function alternatives(exId, { answers = null, injuries = answers?.injuries ?? [], taken = [], max = 4 } = {}) {
  const t = traitsOf(exId);
  if (!t || !EXERCISES[exId]) return [];
  const unit = unitOf(exId);
  const found = [];
  [t.role, ...(FALLBACK[t.role] ?? [])].forEach((role, tier) => {
    exercisesWithRole(role).forEach((id, index) => {
      if (id === exId || taken.includes(id) || !EXERCISES[id] || !sameKind(unit, unitOf(id))) return;
      if (answers && !usable(id, answers)) return;
      const loaded = [...new Set(injuries.map((i) => i.area).filter((area) => stressOf(id).includes(area)))];
      const other = traitsOf(id);
      // Safety first, then a weighted exercise for a weighted one, then the closest movement.
      const lighter = t.needs !== 'none' && other.needs === 'none';
      const rank = (loaded.length ? 100 : 0) + (lighter ? 12 : 0) + tier * 10 + (other.needs === t.needs ? 0 : 1) + (injuries.length && !other.supported ? 0.5 : 0) + index * 0.01;
      found.push({ id, rank, caution: loaded.length ? `Loads your ${loaded.map((a) => AREA_NAME[a] ?? a).join(' and ')}` : '' });
    });
  });
  const seen = new Set();
  return found
    .sort((a, b) => a.rank - b.rank)
    .filter((f) => !seen.has(f.id) && seen.add(f.id))
    .slice(0, max)
    .map(({ id, caution }) => ({ id, caution }));
}

/** A session's items with the day's swaps applied. A swapped item remembers what it replaced. */
export function applySwaps(items, swaps = {}) {
  return items.map((it) => (swaps[it.ex] && EXERCISES[swaps[it.ex]] ? { ...it, ex: swaps[it.ex], from: it.ex } : it));
}
