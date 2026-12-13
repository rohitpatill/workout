// Builds a workout plan from the onboarding answers by fixed rules. No randomness: the same
// answers always give the same plan. Pure functions only, so they can be tested in Node.
//
// Rules, in order:
//   1. Days per week picks the split (full body / upper-lower / push-pull-legs).
//   2. Session length picks how many exercises a day gets.
//   3. Each day is a list of roles ("squat", "row", ...); for each role the best available
//      exercise is chosen: it must fit the equipment, must not load an area marked
//      painful, and must not be a technical lift if the person is new to training. Supported versions are preferred for beginners and for injured areas, and
//      an exercise already used this week is avoided when there is an alternative.
//   4. Experience and goal set the sets, reps and rest.
//   5. Starting weights are the reference weights scaled to the person.
import { EXERCISES } from '../exercise/exercises.js';
import { COMPOUND_ROLES, LOWER_BODY_ROLES, exercisesWithRole, stressOf, traitsOf } from '../exercise/exercise-meta.js';
import { LOADS } from '../workout/loads.js';
import { focusOf } from '../plans/plan-draft.js';

const SHORT = { 0: 'Sun', 1: 'Mon', 2: 'Tue', 3: 'Wed', 4: 'Thu', 5: 'Fri', 6: 'Sat' };

// Roles in priority order: a shorter session keeps the first ones.
const TEMPLATES = {
  full_a: ['Full body A', ['squat', 'push', 'row', 'glute', 'press_overhead', 'core', 'biceps', 'triceps']],
  full_b: ['Full body B', ['single_leg', 'pull_down', 'push_incline', 'hinge', 'delt_side', 'core', 'triceps', 'biceps']],
  full_c: ['Full body C', ['squat', 'row', 'push', 'hamstring', 'delt_rear', 'core', 'biceps', 'calf']],
  upper: ['Upper body', ['push', 'pull_down', 'press_overhead', 'row', 'delt_side', 'biceps', 'triceps', 'delt_rear']],
  lower: ['Lower body', ['squat', 'hinge', 'single_leg', 'hamstring', 'glute', 'calf', 'core', 'core']],
  push: ['Push', ['push_incline', 'push', 'press_overhead', 'delt_side', 'triceps', 'fly', 'triceps']],
  pull: ['Pull', ['pull_down', 'row', 'row', 'delt_rear', 'biceps', 'biceps', 'core']],
  legs: ['Legs and core', ['squat', 'single_leg', 'hamstring', 'glute', 'quad_iso', 'calf', 'core', 'core']],
};

// [weekday, template] for each number of training days.
const SPLITS = {
  2: [[1, 'full_a'], [4, 'full_b']],
  3: [[1, 'full_a'], [3, 'full_b'], [5, 'full_c']],
  4: [[1, 'upper'], [2, 'lower'], [4, 'upper'], [5, 'lower']],
  5: [[1, 'push'], [2, 'pull'], [3, 'legs'], [5, 'upper'], [6, 'lower']],
  6: [[1, 'push'], [2, 'pull'], [3, 'legs'], [4, 'push'], [5, 'pull'], [6, 'legs']],
};

const EXERCISES_PER_SESSION = { 30: 4, 45: 5, 60: 7, 90: 8 };

// When nothing fits a role, try these roles instead (closest first).
const FALLBACK = {
  push_incline: ['push'],
  fly: ['push'],
  press_overhead: ['delt_side', 'push'],
  pull_down: ['row'],
  row: ['pull_down', 'delt_rear'],
  delt_rear: ['row'],
  delt_side: ['press_overhead'],
  hinge: ['glute', 'hamstring'],
  hamstring: ['hinge', 'glute'],
  glute: ['hinge', 'single_leg'],
  quad_iso: ['single_leg', 'squat'],
  squat: ['single_leg'],
  single_leg: ['squat'],
  triceps: ['push'],
  biceps: ['row'],
};

const EQUIPMENT_ALLOWS = { gym: ['gym', 'dumbbells', 'none'], dumbbells: ['dumbbells', 'none'], none: ['none'] };
const EACH_SIDE = ['one-arm-db-row', 'side-plank', 'dead-bug', 'bird-dog', 'pallof-press'];
const EACH_LEG = ['bulgarian-split-squat'];
const AREA_NAME = { lower_back: 'lower back', neck: 'neck', shoulder: 'shoulder', elbow: 'elbow', wrist: 'wrist', hip: 'hip', knee: 'knee', ankle: 'ankle' };

// ---------- choosing exercises ----------

function injuryOn(exId, injuries, statuses) {
  const stress = stressOf(exId);
  return injuries.some((i) => statuses.includes(i.status) && stress.includes(i.area));
}

function usable(exId, a) {
  const t = traitsOf(exId);
  // Lifts that need practice to do safely are not given to someone new to training.
  if (t.technical && a.experience === 'new') return false;
  return EQUIPMENT_ALLOWS[a.equipment].includes(t.needs) && !injuryOn(exId, a.injuries, ['painful']);
}

function score(exId, index, a, usedThisWeek) {
  const t = traitsOf(exId);
  let s = -index * 0.1; // earlier in the list is the more standard choice
  if (a.experience === 'new' && t.supported) s += 2;
  if ((a.experience === 'returning' || a.experience === 'active') && !t.supported && COMPOUND_ROLES.includes(t.role)) s += 1;
  if (injuryOn(exId, a.injuries, ['mild'])) s += t.supported ? 1 : -3;
  if (injuryOn(exId, a.injuries, ['cleared'])) s += t.supported ? 1 : -1.5;
  s -= 4 * (usedThisWeek[exId] ?? 0);
  return s;
}

function pick(role, a, usedThisWeek, usedToday) {
  for (const r of [role, ...(FALLBACK[role] ?? [])]) {
    const options = exercisesWithRole(r)
      .map((id, index) => ({ id, index }))
      .filter(({ id }) => usable(id, a) && !usedToday.has(id));
    if (!options.length) continue;
    options.sort((x, y) => score(y.id, y.index, a, usedThisWeek) - score(x.id, x.index, a, usedThisWeek));
    return options[0].id;
  }
  return null;
}

// ---------- sets, reps, rest ----------

function prescription(exId, a, compoundsSoFar) {
  const t = traitsOf(exId);
  const unit = EXERCISES[exId].unit ?? 'kg';
  const level = a.experience;
  const beginner = level === 'new';
  const seasoned = level === 'returning' || level === 'active';
  const tail = EACH_SIDE.includes(exId) ? ' each side' : EACH_LEG.includes(exId) ? ' each leg' : '';
  let sets;
  let reps;
  let rest;

  if (unit === 'sec') {
    sets = beginner ? 2 : 3;
    reps = `${beginner ? 20 : level === 'some' ? 30 : 45} sec${tail}`;
    rest = 45;
  } else if (t.role === 'core') {
    sets = beginner ? 2 : 3;
    reps = `${tail ? '10' : '10–12'}${tail}`;
    rest = 45;
  } else if (COMPOUND_ROLES.includes(t.role)) {
    const main = seasoned && compoundsSoFar < 2;
    sets = main ? 4 : 3;
    const bodyweight = unit === 'reps';
    reps = (bodyweight ? (beginner ? '6–10' : level === 'some' ? '8–15' : '12–20') : main ? '8–10' : beginner ? '10–12' : level === 'some' ? '8–12' : '10–12') + tail;
    if (exId === 'glute-bridge') reps = '12–15';
    if (exId === 'dips') reps = '6–10';
    if (exId === 'back-extension') reps = '10–12';
    rest = 90;
  } else {
    sets = beginner ? 2 : 3;
    reps = `12–15${tail}`;
    rest = 60;
  }
  if (a.goal === 'general_fitness') sets = Math.min(sets, 3);
  if (a.goal === 'fat_loss') rest = Math.max(45, rest - 15);
  return { ex: exId, sets, reps, rest };
}

// ---------- starting weights ----------

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

function roundLoad(kg, per) {
  if (per === 'each') return kg <= 10 ? Math.round(kg) : Math.round(kg / 2) * 2;
  if (per === 'plates') return Math.round(kg / 5) * 5;
  return Math.round(kg / 2.5) * 2.5;
}
const MIN_LOAD = { each: 2, stack: 5, side: 2.5, total: 10, plates: 0 };

// The reference weights (workout/loads.js) fit a 100 kg man returning to training. Scale
// them to this person, conservatively.
export function scaledLoad(exId, a) {
  const base = LOADS[exId];
  if (!base?.kg) return base ? { ...base } : null;
  // With no equipment there is nothing to load: the movement is done with bodyweight.
  if (a.equipment === 'none') return { bw: true, note: 'Bodyweight only. Slow the lowering phase to make it harder.' };
  const lower = LOWER_BODY_ROLES.includes(traitsOf(exId).role);
  let f = clamp((a.weight_kg / 100) ** 0.67, 0.55, 1.25);
  f *= a.sex === 'female' ? (lower ? 0.7 : 0.55) : a.sex === 'unspecified' ? (lower ? 0.85 : 0.78) : 1;
  f *= { new: 0.65, some: 0.85, returning: 1, active: 1.2 }[a.experience];
  if (a.age >= 65) f *= 0.75;
  else if (a.age >= 55) f *= 0.85;
  if (injuryOn(exId, a.injuries, ['mild', 'cleared'])) f *= 0.8;
  const min = base.kg[0] === 0 ? 0 : MIN_LOAD[base.per];
  const lo = Math.max(min, roundLoad(base.kg[0] * f, base.per));
  const hi = Math.max(lo + base.step, roundLoad(base.kg[1] * f, base.per));
  const out = { kg: [lo, hi], per: base.per, step: base.step };
  // Hinging with a history of back trouble: never add weight inside a session.
  if (exId === 'rdl' && a.injuries.some((i) => i.area === 'lower_back')) {
    out.hold = true;
    out.note = 'Add 5 kg a week only if there was no pain during the lift and none the next morning.';
  } else if (base.note && exId !== 'rdl') out.note = base.note;
  return out;
}

// ---------- the plan ----------

function notes(a) {
  const out = ['Weeks 1–2: finish every set with about 3 reps still in you.', 'When you reach the top of the rep range on every set, add the smallest weight jump next time.', 'Stop any exercise that causes sharp pain, and have it checked before doing it again.'];
  for (const i of a.injuries) {
    const where = AREA_NAME[i.area];
    if (i.status === 'painful') out.push(`Exercises that load your ${where} were left out. See a doctor or physiotherapist before training it.`);
    else if (i.status === 'mild') out.push(`Your ${where} has not been checked by a professional. Lighter, supported exercises were chosen for it; stop if it hurts.`);
  }
  if (a.health_flags.length) out.push('You reported a health condition. Get your doctor’s approval before following this plan.');
  return out;
}

export function generateWorkout(a) {
  const split = SPLITS[a.days_per_week];
  const limit = EXERCISES_PER_SESSION[a.session_minutes];
  const usedThisWeek = {};
  const seen = {};
  const days = split.map(([dow, key]) => {
    const [title, roles] = TEMPLATES[key];
    const usedToday = new Set();
    const items = [];
    let compounds = 0;
    for (const role of roles) {
      if (items.length >= limit) break;
      const exId = pick(role, a, usedThisWeek, usedToday);
      if (!exId) continue;
      usedToday.add(exId);
      items.push(prescription(exId, a, compounds));
      if (COMPOUND_ROLES.includes(traitsOf(exId).role)) compounds += 1;
    }
    for (const id of usedToday) usedThisWeek[id] = (usedThisWeek[id] ?? 0) + 1;
    seen[key] = (seen[key] ?? 0) + 1;
    const repeated = split.filter((s) => s[1] === key).length > 1;
    return { id: `g${dow}`, dow, short: SHORT[dow], name: repeated ? `${title} ${'AB'[seen[key] - 1]}` : title, focus: focusOf(items), items };
  });

  // Fat loss in a gym: finish up to two sessions with an incline walk.
  if (a.goal === 'fat_loss' && a.session_minutes >= 45 && usable('incline-walk', a)) {
    days.slice(0, 2).forEach((d) => d.items.push({ ex: 'incline-walk', sets: 1, reps: a.session_minutes >= 60 ? '10–15 min' : '10 min', rest: 0 }));
  }

  const warmup = exercisesWithRole('mobility')
    .concat(['bird-dog', 'dead-bug', 'glute-bridge'])
    .filter((id) => usable(id, a))
    .map((ex) => ({ ex, sets: 1, reps: EACH_SIDE.includes(ex) ? '10 each side' : '10', rest: 0 }));

  const loads = {};
  for (const item of [...warmup, ...days.flatMap((d) => d.items)]) {
    const load = scaledLoad(item.ex, a);
    if (load) loads[item.ex] = load;
  }
  return { version: 1, warmup, days: days.filter((d) => d.items.length), notes: notes(a), loads };
}
