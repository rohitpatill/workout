// What the stats screens read from the rest of the app, gathered in one place so the
// calculation modules stay free of imports and testable in Node.
import { EXERCISES } from '../exercise/exercises.js';
import { days as planDays } from '../workout/plan.js';
import { meals, targets } from '../diet/diet.js';
import { allDays, body, dateKey } from '../../shared/store.js';

export const nameOf = (ex) => EXERCISES[ex]?.name ?? ex;
/** The muscle regions an exercise works, the main one first. */
export const hlOf = (ex) => EXERCISES[ex]?.hl ?? [];
export const unitOf = (ex) => (EXERCISES[ex]?.unit === 'sec' ? 'sec' : EXERCISES[ex]?.unit === 'min' ? 'min' : 'reps');

export function statsContext() {
  const weighIns = body();
  const [low, high] = targets().weightGoal ?? [];
  const now = weighIns.at(-1)?.w;
  // Which way the weight is meant to move: -1 down, 1 up, 0 when inside the goal range.
  const goal = now && low && high ? (now > high ? -1 : now < low ? 1 : 0) : 0;
  const planRegions = [...new Set(planDays().flatMap((d) => d.items.map((it) => hlOf(it.ex)[0])).filter(Boolean))];
  return {
    days: allDays(),
    body: weighIns,
    today: dateKey(),
    planned: planDays().length,
    meals: meals(),
    targets: targets(),
    hlOf,
    nameOf,
    planRegions: planRegions.length ? planRegions : null,
    goal,
  };
}
