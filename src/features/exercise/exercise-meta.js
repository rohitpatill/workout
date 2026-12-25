// Facts about each exercise that plans are built from: which group it belongs to (for the
// exercise picker) and which body areas it loads (to flag a clash with a reported injury).
// Area names match the injury areas in onboarding/questions.js.
import { EXERCISES } from './exercises.js';
import { LIBRARY_GROUPS, LIBRARY_STRESS, LIBRARY_TRAITS } from './library/index.js';

const GYM_GROUPS = [
  ['chest', 'Chest', ['incline-db-press', 'flat-db-press', 'machine-chest-press', 'incline-machine-press', 'cable-fly', 'push-up', 'dips']],
  ['back', 'Back', ['lat-pulldown', 'wide-pulldown', 'chest-supported-row', 'seated-cable-row', 'one-arm-db-row', 'back-extension']],
  ['shoulders', 'Shoulders', ['seated-db-shoulder-press', 'machine-shoulder-press', 'lateral-raise', 'rear-delt-fly', 'face-pull']],
  ['arms', 'Arms', ['db-curl', 'hammer-curl', 'ez-curl', 'incline-db-curl', 'rope-pushdown', 'overhead-triceps-ext']],
  ['legs', 'Legs and glutes', ['leg-press', 'goblet-squat', 'bulgarian-split-squat', 'rdl', 'hip-thrust', 'lying-leg-curl', 'leg-extension', 'calf-raise']],
  ['core', 'Core', ['plank', 'side-plank', 'pallof-press', 'hanging-knee-raise']],
  ['mobility', 'Warm-up and mobility', ['cat-cow', 'bird-dog', 'dead-bug', 'glute-bridge']],
  ['cardio', 'Cardio', ['incline-walk']],
];

export const GROUPS = GYM_GROUPS.map(([id, title, ids]) => [id, title, [...ids, ...(LIBRARY_GROUPS[id] ?? [])]]);

const GYM_STRESS = {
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

const STRESS = { ...GYM_STRESS, ...LIBRARY_STRESS };

export const stressOf = (exId) => STRESS[exId] ?? [];

/** The reported injuries (from onboarding) that an exercise loads. */
export const clashes = (exId, injuries = []) => injuries.filter((i) => stressOf(exId).includes(i.area));

// What each exercise is for, what it needs, and whether the body is supported while doing
// it (a machine, bench pad or the floor). The plan generator picks exercises by role.
//   needs: 'none' (bodyweight) | 'dumbbells' (a pair of dumbbells) | 'gym'
//   technical: needs practice to do safely, so it is not given to beginners when there is an alternative
const X = (role, needs, supported = false, technical = false) => ({ role, needs, supported, technical });
const GYM_TRAITS = {
  'machine-chest-press': X('push', 'gym', true),
  'flat-db-press': X('push', 'gym'),
  'push-up': X('push', 'none'),
  dips: X('push', 'gym'),
  'incline-machine-press': X('push_incline', 'gym', true),
  'incline-db-press': X('push_incline', 'gym'),
  'cable-fly': X('fly', 'gym'),
  'machine-shoulder-press': X('press_overhead', 'gym', true),
  'seated-db-shoulder-press': X('press_overhead', 'dumbbells'),
  'lat-pulldown': X('pull_down', 'gym', true),
  'wide-pulldown': X('pull_down', 'gym', true),
  'chest-supported-row': X('row', 'gym', true),
  'seated-cable-row': X('row', 'gym'),
  'one-arm-db-row': X('row', 'dumbbells'),
  'lateral-raise': X('delt_side', 'dumbbells'),
  'face-pull': X('delt_rear', 'gym'),
  'rear-delt-fly': X('delt_rear', 'dumbbells'),
  'db-curl': X('biceps', 'dumbbells'),
  'hammer-curl': X('biceps', 'dumbbells'),
  'ez-curl': X('biceps', 'gym'),
  'incline-db-curl': X('biceps', 'gym'),
  'rope-pushdown': X('triceps', 'gym'),
  'overhead-triceps-ext': X('triceps', 'gym'),
  'leg-press': X('squat', 'gym', true),
  'goblet-squat': X('squat', 'dumbbells'),
  'bulgarian-split-squat': X('single_leg', 'none'),
  'leg-extension': X('quad_iso', 'gym', true),
  'lying-leg-curl': X('hamstring', 'gym', true),
  rdl: X('hinge', 'gym', false, true),
  'back-extension': X('hinge', 'gym'),
  'hip-thrust': X('glute', 'gym'),
  'glute-bridge': X('glute', 'none', true),
  'calf-raise': X('calf', 'none'),
  plank: X('core', 'none', true),
  'side-plank': X('core', 'none', true),
  'dead-bug': X('core', 'none', true),
  'bird-dog': X('core', 'none', true),
  'pallof-press': X('core', 'gym'),
  'hanging-knee-raise': X('core', 'gym'),
  'cat-cow': X('mobility', 'none', true),
  'incline-walk': X('cardio', 'gym'),
};

const TRAITS = { ...GYM_TRAITS, ...LIBRARY_TRAITS };

export const traitsOf = (exId) => TRAITS[exId] ?? null;
// How an exercise is done. Rules for health conditions, age and body size use these.
const TAGGED = {
  // lying flat on the back
  supine: ['barbell-bench-press', 'flat-db-press', 'db-floor-press', 'db-floor-fly', 'db-pullover', 'hip-thrust', 'glute-bridge', 'single-leg-glute-bridge', 'db-glute-bridge', 'hamstring-walkout', 'dead-bug', 'crunch', 'bicycle-crunch', 'lying-leg-raise', 'knee-to-chest', 'figure-four-stretch', 'lying-hamstring-stretch', 'lying-twist'],
  // lying face down, or the belly pressed against a pad
  prone: ['prone-w-raise', 'prone-lat-pull', 'reverse-snow-angel', 'superman', 'cobra-stretch', 'lying-leg-curl', 'back-extension', 'chest-supported-row', 'pigeon-stretch'],
  // both feet leave the floor
  impact: ['jumping-jack', 'high-knees'],
  // drives the heart rate up fast
  intense: ['mountain-climber', 'jumping-jack', 'high-knees'],
  // the head goes below the heart, or drops and rises a long way each rep
  head_down: ['pike-push-up', 'back-extension', 'child-pose', 'good-morning', 'rdl', 'db-romanian-deadlift', 'barbell-deadlift', 'wide-leg-fold', 'thread-the-needle'],
  // hanging from, or held up by, the arms
  hang: ['hanging-knee-raise', 'dips', 'pull-up'],
  // hard on the abdominal wall
  belly_load: ['crunch', 'bicycle-crunch', 'lying-leg-raise', 'hanging-knee-raise', 'plank', 'mountain-climber', 'push-up', 'close-push-up', 'pike-push-up', 'superman'],
  // a fall is possible
  balance: ['bulgarian-split-squat', 'step-up', 'reverse-lunge', 'standing-quad-stretch', 'high-knees', 'low-lunge-twist', 'deep-squat-hold'],
  // the arms carry most of the bodyweight
  body_lift: ['pull-up', 'push-up', 'close-push-up', 'pike-push-up', 'dips', 'bench-dip', 'hanging-knee-raise', 'mountain-climber'],
};

export const TAGS = Object.keys(TAGGED);
export const hasTag = (exId, tag) => TAGGED[tag].includes(exId);
export const taggedIds = () => Object.values(TAGGED).flat();

/** Roles where several joints work together; these get more sets and longer rests. */
export const COMPOUND_ROLES = ['push', 'push_incline', 'press_overhead', 'pull_down', 'row', 'squat', 'single_leg', 'hinge', 'glute'];
export const LOWER_BODY_ROLES = ['squat', 'single_leg', 'quad_iso', 'hamstring', 'hinge', 'glute', 'calf'];
/** Exercise ids that have the given role, in the order they are listed above. */
export const exercisesWithRole = (role) => Object.keys(TRAITS).filter((id) => TRAITS[id].role === role);

/** False for stretches and mobility moves: good to do, but not a workout in themselves. */
export const isTraining = (exId) => !['stretch', 'mobility'].includes(TRAITS[exId]?.role);

// Every exercise must be in exactly one group, or it could never be added to a plan.
if (import.meta.env?.DEV) {
  const grouped = GROUPS.flatMap((g) => g[2]);
  const missing = Object.keys(EXERCISES).filter((id) => !grouped.includes(id));
  const unknown = grouped.filter((id) => !EXERCISES[id]);
  const untagged = Object.keys(EXERCISES).filter((id) => !TRAITS[id]);
  const stray = taggedIds().filter((id) => !EXERCISES[id]);
  if (missing.length || unknown.length || untagged.length || stray.length) console.error('exercise-meta: ungrouped', missing, 'unknown', unknown, 'no traits', untagged, 'tagged but unknown', stray);
}
