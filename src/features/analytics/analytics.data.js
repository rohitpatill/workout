// What the stats screens read from the rest of the app, gathered in one place so the
// calculation modules stay free of imports and testable in Node.
import { EXERCISES } from '../exercise/exercises.js';
import { isTraining } from '../exercise/exercise-meta.js';
import { sessions } from './analytics.js';
import { days as planDays } from '../workout/plan.js';
import { meals, targets } from '../diet/diet.js';
import { allDays, body, dateKey } from '../../shared/store.js';

export const nameOf = (ex) => EXERCISES[ex]?.name ?? ex;
/** The muscle regions an exercise works, the main one first. */
export const hlOf = (ex) => EXERCISES[ex]?.hl ?? [];
export const unitOf = (ex) => (EXERCISES[ex]?.unit === 'sec' ? 'sec' : EXERCISES[ex]?.unit === 'min' ? 'min' : 'reps');

/**
 * The day logs as the statistics count them: without stretches and mobility moves, so that
 * one ticked stretch is not a workout. The logs themselves are not changed.
 */
export const trainingDays = () =>
  Object.fromEntries(Object.entries(allDays()).map(([date, log]) => [date, { ...log, sets: Object.fromEntries(Object.entries(log.sets ?? {}).filter(([ex]) => isTraining(ex))) }]));
export const trainedDates = () => sessions(trainingDays()).map((s) => s.date);

/** A new best and what it beat, in words: "24 kg" from "22", or "20 kg × 12" from "× 8". */
export function bestLabel(b) {
  const unit = b.measure === 'kg' ? 'kg' : unitOf(b.ex);
  return b.value === b.before ? [`${b.value} ${unit} × ${b.topR}`, `× ${b.beforeR}`] : [`${b.value} ${unit}`, String(b.before)];
}

export function statsContext() {
  const weighIns = body();
  const [low, high] = targets().weightGoal ?? [];
  const now = weighIns.at(-1)?.w;
  // Which way the weight is meant to move: -1 down, 1 up, 0 when inside the goal range.
  const goal = now && low && high ? (now > high ? -1 : now < low ? 1 : 0) : 0;
  const planRegions = [...new Set(planDays().flatMap((d) => d.items.map((it) => hlOf(it.ex)[0])).filter(Boolean))];
  return {
    days: trainingDays(),
    everything: allDays(),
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
