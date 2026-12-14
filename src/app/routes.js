// Every screen in the app. A view is (root, params, query) => optional cleanup function.
// To add a screen: write the view inside its feature folder and register it here.
import { todayView } from '../features/today/today.view.js';
import { planView, dayView } from '../features/workout/workout.view.js';
import { exerciseView } from '../features/exercise/exercise.view.js';
import { dietView } from '../features/diet/diet.view.js';
import { analyticsView } from '../features/analytics/analytics.view.js';
import { recapView } from '../features/analytics/recap.view.js';
import { progressView } from '../features/progress/progress.view.js';
import { settingsView } from '../features/settings/settings.view.js';
import { adminView } from '../features/admin/admin.view.js';
import { noticeView } from '../features/auth/gate.view.js';
import { onboardingView } from '../features/onboarding/onboarding.view.js';
import { afterProfileEdit } from '../features/generator/generate.js';
import { user } from '../features/auth/auth.js';
import { plansView } from '../features/plans/plans.view.js';
import { planEditorView } from '../features/plans/plan-editor.view.js';

// Wraps a view that lives in a separately downloaded chunk.
const lazy = (load, name) => (root, params, query) => {
  let cleanup = null;
  let cancelled = false;
  load().then((m) => {
    if (!cancelled) cleanup = m[name](root, params, query) ?? null;
  });
  return () => {
    cancelled = true;
    cleanup?.();
  };
};

// Editing the profile answers later. A generated plan in use is rebuilt only if the person
// agrees; see afterProfileEdit.
const profileView = (root) =>
  onboardingView(root, {
    editing: true,
    onDone: async (answers) => {
      await afterProfileEdit(user().id, answers);
      location.hash = '#/settings';
    },
  });

// [pattern, view, tab to highlight]
export const ROUTES = [
  [/^\/$/, todayView, 'today'],
  [/^\/plan$/, planView, 'workout'],
  [/^\/day\/([\w-]+)$/, dayView, 'workout'],
  [/^\/ex\/([\w-]+)$/, exerciseView, 'workout'],
  [/^\/plans$/, plansView, 'workout'],
  [/^\/plans\/(new)$/, planEditorView, 'workout'],
  [/^\/plans\/(edit|copy)\/([\w-]+)$/, planEditorView, 'workout'],
  [/^\/diet$/, dietView, 'diet'],
  [/^\/progress$/, progressView, 'progress'],
  [/^\/stats$/, analyticsView, 'progress'],
  [/^\/recap(?:\/(\d{4}-\d{2}-\d{2}))?$/, recapView, 'progress'],
  [/^\/settings$/, settingsView, 'progress'],
  [/^\/admin$/, adminView, 'progress'],
  [/^\/notice$/, noticeView, 'progress'],
  [/^\/profile$/, profileView, 'progress'],
  [/^\/debug$/, lazy(() => import('../features/viewer3d/debug.view.js'), 'debugView'), ''],
];

export const TABS = [
  ['today', '#/', 'Today'],
  ['workout', '#/plan', 'Workout'],
  ['diet', '#/diet', 'Diet'],
  ['progress', '#/progress', 'Progress'],
];
