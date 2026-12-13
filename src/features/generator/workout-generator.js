// Builds a workout plan from the onboarding answers by fixed rules. No randomness: the same
// answers always give the same plan. Pure functions only, so they can be tested in Node.
//
// Rules, in order:
//   1. Days per week picks the split (full body / upper-lower / push-pull-legs). A focus
//      on the lower or upper body gives that half more days, or puts it first.
//   2. Session length picks how many exercises a day gets.
//   3. Each day is a list of roles ("squat", "row", ...); for each role the best available
//      exercise is chosen: it must fit the equipment, must not load an area marked
//      painful, and must not be a technical lift if the person is new to training. Supported versions are preferred for beginners and for injured areas, and
//      an exercise already used this week is avoided when there is an alternative.
//   4. Experience and goal set the sets, reps and rest.
//   5. Starting weights are the reference weights scaled to the person.
//   6. Fat-loss plans end two sessions with cardio; every session ends with stretches.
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

// The same full-body sessions with the emphasised half of the body moved to the front, so
// it is done fresh and survives when a short session trims the list.
const FOCUS_TEMPLATES = {
  lower: {
    full_a: ['Full body A', ['squat', 'glute', 'push', 'hamstring', 'row', 'single_leg', 'core', 'press_overhead']],
    full_b: ['Full body B', ['single_leg', 'hinge', 'pull_down', 'glute', 'push_incline', 'quad_iso', 'core', 'delt_side']],
    full_c: ['Full body C', ['squat', 'hamstring', 'row', 'glute', 'push', 'calf', 'core', 'delt_rear']],
  },
  upper: {
    full_a: ['Full body A', ['push', 'row', 'squat', 'press_overhead', 'biceps', 'glute', 'triceps', 'core']],
    full_b: ['Full body B', ['pull_down', 'push_incline', 'single_leg', 'delt_side', 'triceps', 'hinge', 'biceps', 'core']],
    full_c: ['Full body C', ['row', 'push', 'squat', 'delt_rear', 'biceps', 'hamstring', 'triceps', 'core']],
  },
};

// [weekday, template] for each number of training days.
const SPLITS = {
  2: [[1, 'full_a'], [4, 'full_b']],
  3: [[1, 'full_a'], [3, 'full_b'], [5, 'full_c']],
  4: [[1, 'upper'], [2, 'lower'], [4, 'upper'], [5, 'lower']],
  5: [[1, 'push'], [2, 'pull'], [3, 'legs'], [5, 'upper'], [6, 'lower']],
  6: [[1, 'push'], [2, 'pull'], [3, 'legs'], [4, 'push'], [5, 'pull'], [6, 'legs']],
};

// With four or more days the emphasis comes from giving that half of the body more days.
const FOCUS_SPLITS = {
  lower: {
    4: [[1, 'legs'], [2, 'upper'], [4, 'lower'], [5, 'full_a']],
    5: [[1, 'legs'], [2, 'upper'], [3, 'lower'], [5, 'upper'], [6, 'legs']],
    6: [[1, 'legs'], [2, 'upper'], [3, 'lower'], [4, 'pull'], [5, 'legs'], [6, 'full_a']],
  },
  upper: {
    4: [[1, 'push'], [2, 'lower'], [4, 'pull'], [5, 'upper']],
    5: [[1, 'push'], [2, 'pull'], [3, 'legs'], [5, 'push'], [6, 'pull']],
    6: [[1, 'push'], [2, 'pull'], [3, 'legs'], [4, 'upper'], [5, 'push'], [6, 'pull']],
  },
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
const EACH_LEG = ['bulgarian-split-squat', 'reverse-lunge', 'step-up', 'single-leg-glute-bridge'];
// Bodyweight moves a beginner can do well, and ones that need a base of strength first.
const BEGINNER_FRIENDLY = ['incline-push-up', 'bodyweight-squat', 'glute-bridge', 'step-up', 'crunch'];
const NEEDS_STRENGTH = ['pike-push-up', 'dips', 'hanging-knee-raise', 'bench-dip', 'single-leg-glute-bridge'];
// Stretches offered at the end of a session, by the kind of day.
const COOLDOWN = {
  full: ['lying-hamstring-stretch', 'chest-opener', 'hip-flexor-stretch'],
  upper: ['cross-body-shoulder-stretch', 'chest-opener', 'child-pose'],
  lower: ['hip-flexor-stretch', 'lying-hamstring-stretch', 'figure-four-stretch'],
  push: ['chest-opener', 'cross-body-shoulder-stretch', 'child-pose'],
  pull: ['child-pose', 'cross-body-shoulder-stretch', 'chest-opener'],
  legs: ['hip-flexor-stretch', 'figure-four-stretch', 'lying-hamstring-stretch'],
};
// Loaded hip hinges: with a back history the weight is never raised inside a session.
const HINGE_LIFTS = ['rdl', 'db-romanian-deadlift'];
const TWO_SIDED_STRETCHES = ['child-pose', 'chest-opener', 'cobra-stretch'];
const AREA_NAME = { lower_back: 'lower back', neck: 'neck', shoulder: 'shoulder', elbow: 'elbow', wrist: 'wrist', hip: 'hip', knee: 'knee', ankle: 'ankle' };

// ---------- choosing exercises ----------

function injuryOn(exId, injuries, statuses) {
  const stress = stressOf(exId);
  return injuries.some((i) => statuses.includes(i.status) && stress.includes(i.area));
}

function usable(exId, a) {
  const t = traitsOf(exId);
  if (!t || !EXERCISES[exId]) return false;
  if (a.experience === 'new' && NEEDS_STRENGTH.includes(exId)) return false;
  // Lifts that need practice to do safely are not given to someone new to training.
  if (t.technical && a.experience === 'new') return false;
  return EQUIPMENT_ALLOWS[a.equipment].includes(t.needs) && !injuryOn(exId, a.injuries, ['painful']);
}

function score(exId, index, a, usedThisWeek) {
  const t = traitsOf(exId);
  let s = -index * 0.1; // earlier in the list is the more standard choice
  if (a.experience === 'new' && t.supported) s += 2;
  if (a.experience === 'new' && BEGINNER_FRIENDLY.includes(exId)) s += 1.5;
  if ((a.experience === 'returning' || a.experience === 'active') && !t.supported && COMPOUND_ROLES.includes(t.role)) s += 1;
  if (injuryOn(exId, a.injuries, ['mild'])) s += t.supported ? 1 : -3;
  if (injuryOn(exId, a.injuries, ['cleared'])) s += t.supported ? 1 : -1.5;
  // Someone past the beginner stage progresses better with a weight they can increase.
  if (a.experience !== 'new' && t.needs !== 'none') s += 2.5;
  s -= 2 * (usedThisWeek[exId] ?? 0);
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
    if (unit === 'reps') {
      // Bodyweight: legs take more reps than pushing; back and hip-hinge moves stay moderate.
      const legs = LOWER_BODY_ROLES.includes(t.role) && t.role !== 'hinge';
      const back = t.role === 'row' || t.role === 'hinge';
      reps = back ? '10–12' : legs ? (beginner ? '10–12' : level === 'some' ? '12–15' : '15–20') : beginner ? '6–10' : level === 'some' ? '8–15' : '12–20';
      if (exId === 'glute-bridge') reps = '12–15';
      if (exId === 'dips') reps = '6–10';
      if (tail) reps = legs ? (beginner ? '8–10' : '10–12') : reps;
      reps += tail;
      rest = 75;
    } else {
      reps = (main ? '8–10' : beginner ? '10–12' : level === 'some' ? '8–12' : '10–12') + tail;
      rest = 90;
    }
  } else {
    sets = beginner ? 2 : 3;
    reps = `${unit === 'reps' ? (beginner ? '8–10' : '10–15') : '12–15'}${tail}`;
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
  if (HINGE_LIFTS.includes(exId) && a.injuries.some((i) => i.area === 'lower_back')) {
    out.hold = true;
    out.note = 'Add 5 kg a week only if there was no pain during the lift and none the next morning.';
  } else if (base.note && !HINGE_LIFTS.includes(exId)) out.note = base.note;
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
  const focus = a.focus ?? 'balanced';
  const split = FOCUS_SPLITS[focus]?.[a.days_per_week] ?? SPLITS[a.days_per_week];
  const limit = EXERCISES_PER_SESSION[a.session_minutes];
  const usedThisWeek = {};
  const seen = {};
  const days = split.map(([dow, key]) => {
    const [title, roles] = FOCUS_TEMPLATES[focus]?.[key] ?? TEMPLATES[key];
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
    // If equipment or injuries left the session short, fill it with core work.
    for (let i = 0; i < 2 && items.length < Math.min(limit, 5); i++) {
      const exId = pick('core', a, usedThisWeek, usedToday);
      if (!exId) break;
      usedToday.add(exId);
      items.push(prescription(exId, a, compounds));
    }
    for (const id of usedToday) usedThisWeek[id] = (usedThisWeek[id] ?? 0) + 1;
    seen[key] = (seen[key] ?? 0) + 1;
    const repeated = split.filter((s) => s[1] === key).length > 1;
    return { id: `g${dow}`, dow, short: SHORT[dow], name: repeated ? `${title} ${'AB'[seen[key] - 1]}` : title, focus: focusOf(items), items, strength: items.length };
  });

  // Fat loss: finish up to two sessions with cardio. In a gym that is an incline walk;
  // otherwise short rounds of whatever cardio move fits.
  if (a.goal === 'fat_loss' && a.session_minutes >= 45) {
    const cardio = exercisesWithRole('cardio').filter((id) => usable(id, a));
    days.slice(0, 2).forEach((d, i) => {
      if (cardio.includes('incline-walk')) d.items.push({ ex: 'incline-walk', sets: 1, reps: a.session_minutes >= 60 ? '10–15 min' : '10 min', rest: 0 });
      else if (cardio.length) d.items.push({ ex: cardio[i % cardio.length], sets: 3, reps: a.experience === 'new' ? '20 sec' : '30 sec', rest: 30 });
    });
  }

  // Cool-down: one stretch after a short session, two otherwise, matched to the day.
  split.forEach(([dow, key]) => {
    const day = days.find((d) => d.dow === dow);
    const kind = key.startsWith('full') ? 'full' : key;
    const stretches = COOLDOWN[kind].filter((id) => usable(id, a)).slice(0, a.session_minutes <= 30 ? 1 : 2);
    for (const ex of stretches) day.items.push({ ex, sets: 1, reps: TWO_SIDED_STRETCHES.includes(ex) ? '30 sec' : '30 sec each side', rest: 0 });
  });

  const warmup = exercisesWithRole('mobility')
    .concat(['bird-dog', 'dead-bug', 'glute-bridge'])
    .filter((id) => usable(id, a))
    .map((ex) => ({ ex, sets: 1, reps: EACH_SIDE.includes(ex) ? '10 each side' : '10', rest: 0 }));

  const loads = {};
  for (const item of [...warmup, ...days.flatMap((d) => d.items)]) {
    const load = scaledLoad(item.ex, a);
    if (load) loads[item.ex] = load;
  }
  // A day with no strength exercise at all is dropped rather than left as stretches only.
  const kept = days.filter((d) => d.strength > 0).map(({ strength: _strength, ...d }) => d);
  return { version: 1, warmup, days: kept, notes: notes(a), loads };
}
