// The plan the app is currently showing. Every screen reads the plan through these
// functions, so it does not matter whether it is the built-in plan (no accounts) or a plan
// loaded from the signed-in user's account (plans.api.js).
import { LOADS as DEFAULT_LOADS } from './loads.js';

let plan = null;

/** Sets the plan to show; null means the user has no plan. */
export function setCurrentPlan(data) {
  plan = data;
}

export const hasPlan = () => !!plan;
export const days = () => plan?.days ?? [];
export const warmup = () => plan?.warmup ?? [];
export const notes = () => plan?.notes ?? [];
/** Whether this plan's cool-down stretches change every week (see generator/stretches.js). */
export const weeklyStretches = () => plan?.stretches === 'weekly';
export const dayByDow = (dow) => days().find((d) => d.dow === dow);
export const dayById = (id) => days().find((d) => d.id === id);

// Starting-weight guidance for an exercise: the plan's own entry if it has one, otherwise
// the general default.
// An exercise swapped in for the day is not in the plan, so the plan has no entry for it;
// main.js supplies one scaled to the person when their answers are known. Exercises that
// are in the plan are never affected.
let outsideLoad = null;
export const setOutsideLoad = (fn) => (outsideLoad = fn);
const inPlan = (exId) => [...days().flatMap((d) => d.items), ...warmup()].some((i) => i.ex === exId);
export const loadFor = (exId) => plan?.loads?.[exId] ?? ((!inPlan(exId) && outsideLoad?.(exId)) || DEFAULT_LOADS[exId]);
