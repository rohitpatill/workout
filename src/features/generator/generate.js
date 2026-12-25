// Turns onboarding answers into a saved plan. Each user has at most one generated plan; it
// is rebuilt in place when they ask for it. Original and custom plans are never touched.
import { activatePlan, activePlanInfo, createPlan, getPlan, loadPlans, plansFresh, savedPlans, updatePlan } from '../workout/plans.api.js';
import { WEEKLY } from './stretches.js';
import { GENERATOR_VERSION, generateWorkout } from './workout-generator.js';

export const GENERATED_NAME = 'Plan from my profile';
export const SWITCH_WARNING = 'Your workouts will follow this plan from today. Everything you have logged so far is kept.';

export const generatedPlan = () => savedPlans().find((p) => p.source === 'generated') ?? null;

export async function saveGeneratedPlan(userId, answers, { activate = false } = {}) {
  // Without the full list an existing generated plan could be missed and a second one made.
  if (!plansFresh()) await loadPlans(userId);
  if (!plansFresh()) throw new Error('Your plans could not be loaded. Check your connection and try again.');
  const data = generateWorkout(answers);
  const existing = generatedPlan();
  if (!existing) return createPlan(userId, { name: GENERATED_NAME, source: 'generated', data, activate });
  await updatePlan(userId, existing.id, { name: existing.name, data });
  if (activate && !existing.is_active) await activatePlan(userId, existing.id);
  return existing.id;
}

/**
 * Brings a plan built by older rules up to the current ones (for example to add the
 * warm-up cardio and cool-down sections). Only the generated plan is rebuilt; it cannot be
 * edited by hand, so nothing the person made is lost. Returns true if it was rebuilt.
 */
export async function upgradeGeneratedPlan(userId, answers) {
  const existing = generatedPlan();
  if (!existing || !answers || existing.version >= GENERATOR_VERSION) return false;
  await saveGeneratedPlan(userId, answers);
  return true;
}

/**
 * Turns weekly stretches on or off for the plan in use, which must be one built from the
 * profile. Only that one mark changes: every exercise, set and weight stays as saved.
 */
export async function setWeeklyStretches(userId, on) {
  const info = activePlanInfo();
  const plan = info?.source === 'generated' ? await getPlan(info.id) : null;
  if (plan?.source !== 'generated') throw new Error('This works only with the plan built from your profile.');
  const { stretches: _was, ...data } = plan.data;
  await updatePlan(userId, plan.id, { name: plan.name, data: on ? { ...data, stretches: WEEKLY } : data });
}

/**
 * After someone edits their profile answers. If they are following the generated plan it
 * is rebuilt, but only once they have agreed to the change. Any other plan is left alone.
 */
export async function afterProfileEdit(userId, answers) {
  const existing = generatedPlan();
  if (!existing?.is_active) return;
  if (!confirm(`Rebuild your workout plan from your new answers?\n\n${SWITCH_WARNING}\n\nChoose Cancel to keep your current plan as it is.`)) return;
  await saveGeneratedPlan(userId, answers);
}
