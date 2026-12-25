// The day's swaps, read from and written to the day's log. A swap lasts for that day only
// and never changes the plan itself.
import { dateKey, dayLog, peekDay, save } from '../../shared/store.js';
import { fitnessProfile } from '../onboarding/onboarding.api.js';
import { followingOriginalPlan } from './plans.api.js';
import { weekNumber, withWeeklyStretches } from '../generator/stretches.js';
import { days, weeklyStretches } from './plan.js';
import { alternatives, applySwaps } from './swap.js';

export const swapsOn = (date = dateKey()) => peekDay(date)?.swaps ?? {};

// The order a session is done in and shown in. An exercise added to a copied plan is stored
// after the cool-down, but still belongs with the workout.
const PARTS = ['main', 'cardio', 'cool'];
const partOf = (item) => PARTS.indexOf(item.part ?? 'main');

// The day as planned for that date: only a plan marked for it gets the week's stretches.
const plannedOn = (day, date) => (day && weeklyStretches() ? withWeeklyStretches(day.items, fitnessProfile(), weekNumber(date), days().indexOf(day)) : (day?.items ?? []));

/** The day's items as they are being done on that date, in order. */
export const itemsOn = (day, date = dateKey()) => applySwaps(plannedOn(day, date), swapsOn(date)).sort((a, b) => partOf(a) - partOf(b));

/** Swaps `from` (an exercise in the plan) for `to` on that date; no `to` undoes the swap. */
export function setSwap(date, from, to) {
  const log = dayLog(date);
  log.swaps ??= {};
  if (to && to !== from) log.swaps[from] = to;
  else delete log.swaps[from];
  if (!Object.keys(log.swaps).length) delete log.swaps;
  save();
}

/** What can stand in for an exercise of this day today. */
export function swapChoices(exId, day, date = dateKey()) {
  const answers = fitnessProfile();
  const taken = [...plannedOn(day, date).map((i) => i.ex), ...Object.values(swapsOn(date))];
  // The original plan was written around a lower-back history, so its choices say when
  // they load the lower back.
  const injuries = answers?.injuries ?? (followingOriginalPlan() ? [{ area: 'lower_back' }] : []);
  return alternatives(exId, { answers, injuries, taken });
}
