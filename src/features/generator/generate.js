// Turns onboarding answers into a saved plan. Each user has at most one generated plan; it
// is rebuilt in place when they ask for it. Original and custom plans are never touched.
import { activatePlan, createPlan, savedPlans, updatePlan } from '../workout/plans.api.js';
import { generateWorkout } from './workout-generator.js';

export const GENERATED_NAME = 'Plan from my profile';
export const SWITCH_WARNING = 'Your workouts will follow this plan from today. Everything you have logged so far is kept.';

export const generatedPlan = () => savedPlans().find((p) => p.source === 'generated') ?? null;

export async function saveGeneratedPlan(userId, answers, { activate = false } = {}) {
  const data = generateWorkout(answers);
  const existing = generatedPlan();
  if (!existing) return createPlan(userId, { name: GENERATED_NAME, source: 'generated', data, activate });
  await updatePlan(userId, existing.id, { name: existing.name, data });
  if (activate && !existing.is_active) await activatePlan(userId, existing.id);
  return existing.id;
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
