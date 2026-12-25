// The cool-down stretches of a plan built from the profile, changed every week. Repeating a
// stretch within a week is what makes it work; changing them from week to week reaches the
// muscles a fixed set of three never would.
//
// The saved plan is not rewritten: it only carries `stretches: 'weekly'`, and the week's
// stretches are worked out when a session is shown. Plans without that mark, which includes
// every custom and original plan, are never touched. Pure functions, no randomness.
import { LOWER_BODY_ROLES, exercisesWithRole, stressOf, traitsOf } from '../exercise/exercise-meta.js';
import { limits, usable } from './workout-generator.js';

export const WEEKLY = 'weekly';

// Each list is one part of the body; a session takes one stretch from each of its lists.
const HAMSTRINGS = ['lying-hamstring-stretch', 'seated-forward-fold', 'wide-leg-fold'];
const HIP_FRONT = ['hip-flexor-stretch', 'standing-quad-stretch', 'low-lunge-twist', 'standing-calf-stretch'];
const HIPS = ['figure-four-stretch', 'butterfly-stretch', 'pigeon-stretch', 'knee-to-chest', 'frog-stretch', 'deep-squat-hold'];
const CHEST = ['chest-opener', 'doorway-chest-stretch', 'cobra-stretch'];
const ARMS = ['cross-body-shoulder-stretch', 'overhead-triceps-stretch', 'wrist-stretch', 'neck-side-stretch'];
const BACK = ['child-pose', 'thread-the-needle', 'side-bend-stretch', 'lying-twist'];
const AREAS = {
  lower: [HIPS, HAMSTRINGS, HIP_FRONT],
  upper: [CHEST, BACK, ARMS],
  full: [[...HIPS.slice(0, 3), ...HAMSTRINGS], [...CHEST, ...ARMS.slice(0, 2)], [...HIP_FRONT, ...BACK]],
};
// Deep positions that take some practice or strong, healthy joints.
const DEEP = ['pigeon-stretch', 'frog-stretch', 'deep-squat-hold', 'low-lunge-twist', 'wide-leg-fold'];
const BOTH_SIDES_AT_ONCE = ['child-pose', 'chest-opener', 'cobra-stretch', 'butterfly-stretch', 'wide-leg-fold', 'frog-stretch', 'deep-squat-hold', 'seated-forward-fold', 'doorway-chest-stretch'];
const SHORT_HOLD = ['neck-side-stretch', 'wrist-stretch'];

const kindOf = (items) => {
  const roles = items.filter((i) => !i.part).map((i) => traitsOf(i.ex)?.role);
  const legs = roles.filter((r) => LOWER_BODY_ROLES.includes(r)).length;
  const arms = roles.filter((r) => r && r !== 'core' && !LOWER_BODY_ROLES.includes(r)).length;
  return legs >= arms * 2 ? 'lower' : arms >= legs * 2 ? 'upper' : 'full';
};

/** Stretches this person can be given: nothing deep for a beginner, nothing on a sore area. */
export function stretchesFor(a) {
  const gentle = a.experience === 'new' || limits(a).frail;
  return exercisesWithRole('stretch').filter((id) => usable(id, a) && !(gentle && DEEP.includes(id)) && !a.injuries.some((i) => stressOf(id).includes(i.area)));
}

/** Number of the week a date key falls in, counted from a fixed Monday. */
export const weekNumber = (dateKey) => Math.floor((Date.parse(`${dateKey}T00:00Z`) - Date.parse('2024-01-01T00:00Z')) / 604800000);

/**
 * A session's items with this week's stretches in place of the saved ones. Everything else
 * comes back exactly as it was. nth is the session's place in the week, so two leg days in
 * one week do not get the same three.
 */
export function withWeeklyStretches(items, a, week, nth = 0) {
  const slots = items.filter((i) => i.part === 'cool').length;
  if (!slots || !a) return items;
  const allowed = stretchesFor(a);
  const areas = AREAS[kindOf(items)];
  const turn = week + nth;
  const picked = [];
  const free = (list) => list.filter((id) => allowed.includes(id) && !picked.includes(id));
  for (let k = 0; k < slots; k++) {
    // A short session has fewer stretches than areas, so the areas take turns as well.
    const own = free(areas[(k + (slots < areas.length ? turn : 0)) % areas.length]);
    const list = own.length ? own : free(areas.flat()).length ? free(areas.flat()) : free(allowed);
    if (list.length) picked.push(list[turn % list.length]);
  }
  // Too little left after injuries and health rules: keep the saved stretches.
  if (picked.length < slots) return items;
  let k = 0;
  return items.map((i) => {
    if (i.part !== 'cool') return i;
    const ex = picked[k++];
    return { ex, sets: 1, reps: `${SHORT_HOLD.includes(ex) ? 20 : 30} sec${BOTH_SIDES_AT_ONCE.includes(ex) ? '' : ' each side'}`, rest: 0, part: 'cool' };
  });
}
