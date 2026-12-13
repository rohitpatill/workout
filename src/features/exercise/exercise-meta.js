// Facts about each exercise that plans are built from: which group it belongs to (for the
// exercise picker) and which body areas it loads (to flag a clash with a reported injury).
// Area names match the injury areas in onboarding/questions.js.
import { EXERCISES } from './exercises.js';

export const GROUPS = [
  ['chest', 'Chest', ['incline-db-press', 'flat-db-press', 'machine-chest-press', 'incline-machine-press', 'cable-fly', 'push-up', 'dips']],
  ['back', 'Back', ['lat-pulldown', 'wide-pulldown', 'chest-supported-row', 'seated-cable-row', 'one-arm-db-row', 'back-extension']],
  ['shoulders', 'Shoulders', ['seated-db-shoulder-press', 'machine-shoulder-press', 'lateral-raise', 'rear-delt-fly', 'face-pull']],
  ['arms', 'Arms', ['db-curl', 'hammer-curl', 'ez-curl', 'incline-db-curl', 'rope-pushdown', 'overhead-triceps-ext']],
  ['legs', 'Legs and glutes', ['leg-press', 'goblet-squat', 'bulgarian-split-squat', 'rdl', 'hip-thrust', 'lying-leg-curl', 'leg-extension', 'calf-raise']],
  ['core', 'Core', ['plank', 'side-plank', 'pallof-press', 'hanging-knee-raise']],
  ['mobility', 'Warm-up and mobility', ['cat-cow', 'bird-dog', 'dead-bug', 'glute-bridge']],
  ['cardio', 'Cardio', ['incline-walk']],
];

const STRESS = {
  'incline-db-press': ['shoulder', 'elbow', 'wrist'],
  'flat-db-press': ['shoulder', 'elbow', 'wrist'],
  'machine-chest-press': ['shoulder', 'elbow'],
  'incline-machine-press': ['shoulder', 'elbow'],
  'cable-fly': ['shoulder'],
  'push-up': ['shoulder', 'elbow', 'wrist'],
  dips: ['shoulder', 'elbow', 'wrist'],
  'lat-pulldown': ['shoulder', 'elbow'],
  'wide-pulldown': ['shoulder', 'elbow'],
  'chest-supported-row': ['shoulder', 'elbow'],
  'seated-cable-row': ['lower_back', 'shoulder', 'elbow'],
  'one-arm-db-row': ['lower_back', 'shoulder', 'elbow'],
  'back-extension': ['lower_back'],
  'seated-db-shoulder-press': ['shoulder', 'elbow', 'neck'],
  'machine-shoulder-press': ['shoulder', 'elbow', 'neck'],
  'lateral-raise': ['shoulder'],
  'rear-delt-fly': ['shoulder', 'lower_back'],
  'face-pull': ['shoulder'],
  'db-curl': ['elbow', 'wrist'],
  'hammer-curl': ['elbow', 'wrist'],
  'ez-curl': ['elbow', 'wrist'],
  'incline-db-curl': ['elbow', 'wrist', 'shoulder'],
  'rope-pushdown': ['elbow'],
  'overhead-triceps-ext': ['elbow', 'shoulder'],
  'leg-press': ['knee', 'hip', 'lower_back'],
  'goblet-squat': ['knee', 'hip', 'ankle', 'lower_back'],
  'bulgarian-split-squat': ['knee', 'hip', 'ankle'],
  rdl: ['lower_back', 'hip'],
  'hip-thrust': ['hip', 'lower_back'],
  'lying-leg-curl': ['knee'],
  'leg-extension': ['knee'],
  'calf-raise': ['ankle'],
  plank: ['shoulder', 'lower_back'],
  'side-plank': ['shoulder'],
  'pallof-press': [],
  'hanging-knee-raise': ['shoulder', 'hip'],
  'cat-cow': ['wrist', 'knee'],
  'bird-dog': ['wrist', 'knee'],
  'dead-bug': [],
  'glute-bridge': [],
  'incline-walk': ['knee', 'ankle'],
};

export const stressOf = (exId) => STRESS[exId] ?? [];

/** The reported injuries (from onboarding) that an exercise loads. */
export const clashes = (exId, injuries = []) => injuries.filter((i) => stressOf(exId).includes(i.area));

// Every exercise must be in exactly one group, or it could never be added to a plan.
if (import.meta.env?.DEV) {
  const grouped = GROUPS.flatMap((g) => g[2]);
  const missing = Object.keys(EXERCISES).filter((id) => !grouped.includes(id));
  const unknown = grouped.filter((id) => !EXERCISES[id]);
  if (missing.length || unknown.length) console.error('exercise-meta: ungrouped', missing, 'unknown', unknown);
}
