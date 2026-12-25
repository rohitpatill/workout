// Builds a workout plan from the onboarding answers by fixed rules. No randomness: the same
// answers always give the same plan. Pure functions only, so they can be tested in Node.
//
// Rules, in order:
//   1. Days per week picks the split (full body / upper-lower / push-pull-legs). A focus
//      on the lower or upper body gives that half more days, or puts it first.
//   2. Session length picks how many exercises a day gets.
//   3. Each day is a list of roles ("squat", "row", ...); for each role the best available
//      exercise is chosen: it must fit the equipment, must not load an area marked
//      painful, and must not be a technical lift if the person is new to training.
//      Supported versions are preferred for beginners and for injured areas, and an
//      exercise already used this week is avoided when there is an alternative.
//   4. Health conditions, age and body size remove whole kinds of exercise (see AVOID)
//      and switch the plan to moderate effort: more reps, lighter weights, longer rests.
//   5. Experience and goal set the sets, reps and rest.
//   6. Starting weights are the reference weights scaled to the person.
//   7. Every session opens with a warm-up: a few minutes of easy cardio, then mobility
//      moves. Hard cardio is never put before the weights, where it would tire the
//      muscles about to be trained.
//   8. Every plan except a pure muscle-building one, and any plan for diabetes or high
//      blood pressure, ends some sessions with cardio. Every session ends with a
//      cool-down of stretches for the muscles just trained.
//
// Items carry `part: 'cardio'` or `part: 'cool'` so the screen can show the session in
// sections (warm-up, workout, cardio, cool-down).
//
// The health rules follow the usual public guidance (ACSM exercise guidelines, ACOG on
// exercise in pregnancy, ADA on diabetes, AHA on blood pressure). They make the plan more
// cautious; they do not replace a doctor's clearance, and the plan's notes say so.
import { EXERCISES } from '../exercise/exercises.js';
import { COMPOUND_ROLES, LOWER_BODY_ROLES, TAGS, exercisesWithRole, hasTag, stressOf, traitsOf } from '../exercise/exercise-meta.js';
import { LOADS } from '../workout/loads.js';
import { focusOf } from '../plans/plan-draft.js';

// Raised whenever the rules change what a plan contains, so plans built by older rules
// can be rebuilt (see generate.js).
export const GENERATOR_VERSION = 2;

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
export const FALLBACK = {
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
const EACH_SIDE = ['one-arm-db-row', 'side-plank', 'dead-bug', 'bird-dog', 'pallof-press', 'open-book'];
const EACH_LEG = ['bulgarian-split-squat', 'reverse-lunge', 'step-up', 'single-leg-glute-bridge', 'side-lying-leg-raise', 'donkey-kick'];
// Bodyweight moves a beginner can do well, and ones that need a base of strength first.
const BEGINNER_FRIENDLY = ['incline-push-up', 'bodyweight-squat', 'glute-bridge', 'step-up', 'crunch', 'good-morning'];
const NEEDS_STRENGTH = ['pike-push-up', 'dips', 'hanging-knee-raise', 'bench-dip', 'single-leg-glute-bridge', 'close-push-up', 'hamstring-walkout', 'pull-up'];
// The gentlest version of a movement: first choice for someone who needs it, last otherwise.
const EASY_VERSIONS = ['wall-push-up', 'wall-slide'];
// When a day's own exercises are ruled out, it is filled from these roles, in this order.
const FILL = ['core', 'core', 'glute', 'calf', 'hamstring', 'squat', 'row', 'push', 'biceps', 'triceps', 'delt_side', 'mobility'];
// Standing stretches that take the place of any cool-down stretch that is ruled out.
const COOLDOWN_SPARE = ['chest-opener', 'cross-body-shoulder-stretch', 'standing-calf-stretch', 'hip-flexor-stretch', 'standing-quad-stretch'];
// Stretches offered at the end of a session, by the kind of day.
const COOLDOWN = {
  full: ['lying-hamstring-stretch', 'chest-opener', 'hip-flexor-stretch'],
  upper: ['cross-body-shoulder-stretch', 'chest-opener', 'child-pose'],
  lower: ['hip-flexor-stretch', 'lying-hamstring-stretch', 'figure-four-stretch'],
  push: ['chest-opener', 'cross-body-shoulder-stretch', 'child-pose'],
  pull: ['child-pose', 'cross-body-shoulder-stretch', 'chest-opener'],
  legs: ['hip-flexor-stretch', 'figure-four-stretch', 'lying-hamstring-stretch'],
};
// Cardio done sitting down: first choice when standing for it is a fall or joint risk.
const SEATED_CARDIO = ['stationary-bike'];
// Loaded hip hinges: with a back history the weight is never raised inside a session.
const HINGE_LIFTS = ['rdl', 'db-romanian-deadlift', 'barbell-deadlift'];
const TWO_SIDED_STRETCHES = ['child-pose', 'chest-opener', 'cobra-stretch'];
export const AREA_NAME = { lower_back: 'lower back', neck: 'neck', shoulder: 'shoulder', elbow: 'elbow', wrist: 'wrist', hip: 'hip', knee: 'knee', ankle: 'ankle' };

// ---------- who the plan is for ----------

// Kinds of exercise (tags in exercise-meta.js) left out for each health condition.
const AVOID = {
  // No lying flat on the back or belly, no jumping, no hard abdominal work, low fall risk.
  pregnant: ['supine', 'prone', 'impact', 'intense', 'belly_load', 'hang', 'head_down', 'balance'],
  // Nothing that spikes the heart rate or blood pressure.
  heart: ['impact', 'intense', 'hang', 'head_down'],
  blood_pressure: ['intense', 'head_down'],
  // Nothing head-down, nothing where a faint means a fall.
  dizziness: ['impact', 'intense', 'hang', 'head_down', 'balance'],
  surgery: ['impact', 'intense', 'hang'],
};
const CAREFUL = ['heart', 'blood_pressure', 'pregnant', 'surgery', 'dizziness'];
const BMI_HIGH = 30;
const BMI_VERY_HIGH = 35;
const cache = new WeakMap();

/** What the answers rule out and how hard the plan may push. */
export function limits(a) {
  if (cache.has(a)) return cache.get(a);
  const flags = a.health_flags ?? [];
  const bmi = a.weight_kg / (a.height_cm / 100) ** 2;
  const careful = flags.some((f) => CAREFUL.includes(f));
  const avoid = new Set(flags.flatMap((f) => AVOID[f] ?? []));
  // Jumping is hard on older joints and on joints carrying a lot of weight.
  if (a.age >= 65 || bmi >= BMI_VERY_HIGH) avoid.add('impact');
  if (bmi >= BMI_VERY_HIGH) avoid.add('body_lift');
  const older = a.age >= 65 && a.experience !== 'active';
  const out = {
    avoid,
    careful,
    bmi,
    // Moderate effort: no heavy low-rep sets, lighter weights, shorter holds.
    gentle: careful || a.age >= 65 || a.age < 18,
    // Needs the easiest version of a movement where one exists.
    frail: careful || a.age >= 60 || bmi >= BMI_HIGH,
    noTechnical: a.experience === 'new' || careful || older,
    noHard: a.experience === 'new' || older || flags.includes('pregnant'),
  };
  cache.set(a, out);
  return out;
}

// ---------- choosing exercises ----------

function injuryOn(exId, injuries, statuses) {
  const stress = stressOf(exId);
  return injuries.some((i) => statuses.includes(i.status) && stress.includes(i.area));
}

export function usable(exId, a) {
  const t = traitsOf(exId);
  if (!t || !EXERCISES[exId]) return false;
  const who = limits(a);
  if (!EQUIPMENT_ALLOWS[a.equipment].includes(t.needs)) return false;
  if (injuryOn(exId, a.injuries, ['painful'])) return false;
  if (who.noHard && NEEDS_STRENGTH.includes(exId)) return false;
  // Lifts that need practice to do safely are not given to someone new to training, to
  // someone who must train carefully, or for an area with pain nobody has checked.
  if (t.technical && (who.noTechnical || injuryOn(exId, a.injuries, ['mild']))) return false;
  return !TAGS.some((tag) => who.avoid.has(tag) && hasTag(exId, tag));
}

function score(exId, index, a, usedThisWeek) {
  const t = traitsOf(exId);
  let s = -index * 0.1; // earlier in the list is the more standard choice
  if (a.experience === 'new' && t.supported) s += 2;
  if (a.experience === 'new' && BEGINNER_FRIENDLY.includes(exId)) s += 1.5;
  if ((a.experience === 'returning' || a.experience === 'active') && !t.supported && COMPOUND_ROLES.includes(t.role)) s += 1;
  const who = limits(a);
  // An exercise that leaves a troubled area alone beats one that loads it; if it must be
  // loaded, a supported version beats a free one.
  if (injuryOn(exId, a.injuries, ['mild'])) s += t.supported ? -1 : -3;
  if (injuryOn(exId, a.injuries, ['cleared'])) s += t.supported ? 0 : -1.5;
  // Wall versions are for training with no equipment; a machine or dumbbell that can be
  // set light does the same job better.
  if (EASY_VERSIONS.includes(exId)) s += a.equipment !== 'none' ? -4 : who.frail ? 2 : a.experience === 'new' ? -1 : -4;
  if (who.frail && a.experience !== 'new' && t.supported) s += 1;
  if (who.bmi >= BMI_HIGH && hasTag(exId, 'body_lift')) s -= 3;
  if (a.age >= 60 && hasTag(exId, 'balance')) s -= 2;
  // Someone past the beginner stage progresses better with a weight they can increase.
  if (a.experience !== 'new' && t.needs !== 'none') s += 2.5;
  // Someone training regularly gets the barbell lift as the first choice for its movement.
  if (a.experience === 'active' && t.technical) s += 0.8;
  s -= 2 * (usedThisWeek[exId] ?? 0);
  return s;
}

function pick(role, a, usedThisWeek, usedToday) {
  let first = null;
  for (const r of [role, ...(FALLBACK[role] ?? [])]) {
    const options = exercisesWithRole(r)
      .map((id, index) => ({ id, index }))
      .filter(({ id }) => usable(id, a) && !usedToday.has(id));
    if (!options.length) continue;
    options.sort((x, y) => score(y.id, y.index, a, usedThisWeek) - score(x.id, x.index, a, usedThisWeek));
    const best = options[0].id;
    // A sore area nobody has checked is left alone when a nearby movement can do the job
    // without loading it; otherwise the first choice stands.
    if (!injuryOn(best, a.injuries, ['mild'])) return best;
    first ??= best;
  }
  return first;
}

// ---------- sets, reps, rest ----------

function prescription(exId, a, compoundsSoFar) {
  const t = traitsOf(exId);
  const unit = EXERCISES[exId].unit ?? 'kg';
  const level = a.experience;
  const beginner = level === 'new';
  const seasoned = level === 'returning' || level === 'active';
  const tail = EACH_SIDE.includes(exId) ? ' each side' : EACH_LEG.includes(exId) ? ' each leg' : '';
  const who = limits(a);
  // Moderate effort for anyone who must train carefully, and for an unchecked sore area.
  const gentle = who.gentle || injuryOn(exId, a.injuries, ['mild']);
  let sets;
  let reps;
  let rest;

  if (unit === 'sec') {
    sets = beginner ? 2 : 3;
    reps = `${beginner || gentle ? 20 : level === 'some' ? 30 : 45} sec${tail}`;
    rest = 45;
  } else if (t.role === 'core') {
    sets = beginner ? 2 : 3;
    reps = `${tail ? '10' : '10–12'}${tail}`;
    rest = 45;
  } else if (COMPOUND_ROLES.includes(t.role)) {
    const main = seasoned && compoundsSoFar < 2 && !gentle;
    sets = main ? 4 : 3;
    if (unit === 'reps') {
      // Bodyweight: legs take more reps than pushing; back and hip-hinge moves stay moderate.
      const legs = LOWER_BODY_ROLES.includes(t.role) && t.role !== 'hinge';
      const back = t.role === 'row' || t.role === 'hinge';
      reps = back ? '10–12' : legs ? (beginner ? '10–12' : level === 'some' ? '12–15' : '15–20') : beginner ? '6–10' : level === 'some' ? '8–15' : '12–20';
      if (exId === 'glute-bridge') reps = '12–15';
      if (exId === 'dips') reps = '6–10';
      if (exId === 'pull-up') reps = '5–10';
      if (tail) reps = legs ? (beginner ? '8–10' : '10–12') : reps;
      reps += tail;
      rest = 75;
    } else {
      reps = (gentle ? '12–15' : main ? '8–10' : beginner ? '10–12' : level === 'some' ? '8–12' : '10–12') + tail;
      rest = 90;
    }
  } else {
    sets = beginner ? 2 : 3;
    reps = `${unit === 'reps' ? (beginner ? '8–10' : '10–15') : '12–15'}${tail}`;
    rest = 60;
  }
  if (a.goal === 'general_fitness' || gentle) sets = Math.min(sets, 3);
  // Longer rests let the heart rate and blood pressure settle between sets.
  if (who.careful) rest = Math.max(rest, 75);
  else if (a.goal === 'fat_loss') rest = Math.max(45, rest - 15);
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
  // Strength follows muscle, not total weight: bodyweight above a BMI of 27 is not counted.
  const who = limits(a);
  const counted = Math.min(a.weight_kg, 27 * (a.height_cm / 100) ** 2);
  let f = clamp((counted / 100) ** 0.67, 0.55, 1.25);
  f *= a.sex === 'female' ? (lower ? 0.7 : 0.55) : a.sex === 'unspecified' ? (lower ? 0.85 : 0.78) : 1;
  f *= { new: 0.65, some: 0.85, returning: 1, active: 1.2 }[a.experience];
  if (a.age >= 65) f *= 0.75;
  else if (a.age >= 55) f *= 0.85;
  if (a.age < 18) f *= 0.85;
  if (who.careful) f *= 0.8;
  if (injuryOn(exId, a.injuries, ['mild'])) f *= 0.7;
  else if (injuryOn(exId, a.injuries, ['cleared'])) f *= 0.8;
  const min = base.kg[0] === 0 ? 0 : MIN_LOAD[base.per];
  const lo = Math.max(min, roundLoad(base.kg[0] * f, base.per));
  const hi = Math.max(lo + base.step, roundLoad(base.kg[1] * f, base.per));
  const out = { kg: [lo, hi], per: base.per, step: base.step };
  // Hinging with a history of back trouble: never add weight inside a session.
  if (HINGE_LIFTS.includes(exId) && a.injuries.some((i) => i.area === 'lower_back')) {
    out.hold = true;
    out.note = 'Add 5 kg a week only if there was no pain during the lift and none the next morning.';
  } else if (base.note && (!HINGE_LIFTS.includes(exId) || exId === 'barbell-deadlift')) out.note = base.note;
  return out;
}

// ---------- the plan ----------

const HEALTH_NOTE = {
  heart: 'Heart condition or chest pain: do not start until a doctor has cleared you for exercise. Stop at once and get help if you feel chest pain, unusual breathlessness, a racing or uneven heartbeat, or dizziness.',
  blood_pressure: 'High blood pressure: never hold your breath while lifting. Skip training on a day your reading is high or you feel unwell, and ask your doctor what reading is too high for you to train.',
  diabetes: 'Diabetes: check your blood sugar before and after training, keep a fast sugar source with you, and check your feet after each session. Ask your doctor how to time food and medicine around exercise.',
  pregnant: 'Pregnant or recently gave birth: get your doctor’s or midwife’s approval first, and after a birth wait for your check-up. Exercises lying flat on your back or belly, jumping and hard abdominal work were left out. Keep the effort where you can still talk, and stop if you feel pain, bleeding, dizziness or contractions.',
  surgery: 'Recent surgery: get your surgeon’s approval before starting, and follow their limits over anything in this plan.',
  dizziness: 'Dizziness or fainting: have it checked before you train. Head-down positions, jumping and balance exercises were left out. Get up from the floor slowly and sit down if you feel light-headed.',
  other: 'You reported a condition a doctor is treating. Get their approval before following this plan.',
};

function notes(a, days) {
  const out = [
    'Start every session with the warm-up: a few minutes of easy cardio, then the mobility moves. Easy means you can still talk in full sentences.',
    'After the last exercise, walk slowly for 2–3 minutes, then do the cool-down stretches. Ease into each stretch and hold it still; it should never hurt.',
    'Weeks 1–2: finish every set with about 3 reps still in you.', 'When you reach the top of the rep range on every set, add the smallest weight jump next time.', 'Stop any exercise that causes sharp pain, and have it checked before doing it again.'];
  for (const i of a.injuries) {
    const where = AREA_NAME[i.area];
    if (i.status === 'painful') out.push(`Exercises that load your ${where} were left out. See a doctor or physiotherapist before training it.`);
    else if (i.status === 'mild') out.push(`Your ${where} has not been checked by a professional. Lighter, supported exercises were chosen for it; stop if it hurts.`);
  }
  const who = limits(a);
  for (const f of a.health_flags) if (HEALTH_NOTE[f]) out.push(HEALTH_NOTE[f]);
  if (who.careful) out.push('Because of what you reported, this plan uses moderate effort: lighter weights, more reps and longer rests. Finish every set with 3 or more reps still in you, and breathe out as you lift.');
  if (who.bmi >= BMI_VERY_HIGH) out.push('Jumping and exercises that put your full bodyweight on your arms were left out to protect your joints. They can come back as you get lighter and stronger.');
  if (a.age >= 65) out.push('Hold on to something steady for any exercise where you feel unsure of your balance.');
  if (a.age < 18) out.push('Under 18: learn the movements with light weights and good form before adding load, and train with an adult or coach nearby.');
  if (!days.some((d) => d.items.some((i) => i.part === 'cardio'))) out.push(who.careful ? 'On rest days a gentle walk helps recovery, if your doctor agrees.' : 'On rest days a 20–30 minute walk helps recovery and keeps your heart fit.');
  if (a.experience === 'new' && a.days_per_week >= 5) out.push('Five or six days a week is a lot when you are starting. If you feel run down or sore for days, drop a day.');
  return out;
}

// Easy cardio that opens the warm-up: a machine when there is one, otherwise marching or
// shadow boxing. Nothing jumping or hard, and a sore joint is spared when possible.
function warmupCardio(a) {
  const who = limits(a);
  const light = exercisesWithRole('cardio').filter((id) => usable(id, a) && !hasTag(id, 'intense') && !hasTag(id, 'impact'));
  if (!light.length) return null;
  const seatedFirst = who.bmi >= BMI_VERY_HIGH || a.age >= 65 || a.health_flags.includes('dizziness');
  const rank = (id) =>
    (injuryOn(id, a.injuries, ['mild', 'cleared']) ? 10 : 0) + (EXERCISES[id].unit === 'min' ? 0 : 4) + (seatedFirst && SEATED_CARDIO.includes(id) ? -1 : 0) + light.indexOf(id) * 0.1;
  const ex = [...light].sort((x, y) => rank(x) - rank(y))[0];
  const minutes = EXERCISES[ex].unit === 'min';
  const short = a.session_minutes <= 30;
  // A slower, longer start for anyone whose heart or joints need more time to get going.
  const reps = !minutes || short ? '3 min' : who.careful || a.age >= 60 ? '5–8 min' : '5 min';
  return { ex, sets: 1, reps, rest: 0, part: 'cardio' };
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
    // If equipment, injuries or health rules left the session short, fill it: core work
    // first, then whatever other part of the body can still be trained.
    for (const role of FILL) {
      if (items.length >= Math.min(limit, 5)) break;
      const exId = pick(role, a, usedThisWeek, usedToday);
      if (!exId) continue;
      usedToday.add(exId);
      items.push(prescription(exId, a, compounds));
    }
    for (const id of usedToday) usedThisWeek[id] = (usedThisWeek[id] ?? 0) + 1;
    seen[key] = (seen[key] ?? 0) + 1;
    const repeated = split.filter((s) => s[1] === key).length > 1;
    return { id: `g${dow}`, dow, short: SHORT[dow], name: repeated ? `${title} ${'AB'[seen[key] - 1]}` : title, focus: focusOf(items), items, strength: items.length };
  });

  // Cardio after the weights: for every goal except pure muscle building, and always for
  // diabetes and high blood pressure, which both gain from it. Two sessions a week, three
  // for fat loss on four or more days. Steady machine work when there is a machine;
  // otherwise rounds of a cardio move, low-impact ones first for beginners and for anyone
  // who needs the easier version.
  const who = limits(a);
  const wantsCardio = a.goal !== 'muscle_gain' || a.health_flags.includes('diabetes') || a.health_flags.includes('blood_pressure');
  const cardioSessions = a.goal === 'fat_loss' && days.length >= 4 ? 3 : 2;
  if (wantsCardio && a.session_minutes >= 45) {
    const cardio = exercisesWithRole('cardio').filter((id) => usable(id, a));
    const steady = cardio.filter((id) => EXERCISES[id].unit === 'min');
    const hard = cardio.filter((id) => EXERCISES[id].unit !== 'min' && hasTag(id, 'intense'));
    const easy = cardio.filter((id) => EXERCISES[id].unit !== 'min' && !hasTag(id, 'intense'));
    const rounds = who.frail || a.experience === 'new' ? [...easy, ...hard] : [...hard, ...easy];
    days.slice(0, cardioSessions).forEach((d, i) => {
      if (steady.length) d.items.push({ ex: steady[i % steady.length], sets: 1, reps: a.session_minutes >= 60 ? '10–15 min' : '10 min', rest: 0, part: 'cardio' });
      else if (rounds.length) {
        const ex = rounds[i % rounds.length];
        d.items.push({ ex, sets: 3, reps: !hasTag(ex, 'intense') ? '60 sec' : a.experience === 'new' ? '20 sec' : '30 sec', rest: 30, part: 'cardio' });
      }
    });
  }

  // Cool-down: two stretches after a short session, three otherwise, matched to the day.
  split.forEach(([dow, key]) => {
    const day = days.find((d) => d.dow === dow);
    const kind = key.startsWith('full') ? 'full' : key;
    const stretches = [...new Set([...COOLDOWN[kind], ...COOLDOWN_SPARE])].filter((id) => usable(id, a)).slice(0, a.session_minutes <= 30 ? 2 : 3);
    for (const ex of stretches) day.items.push({ ex, sets: 1, reps: TWO_SIDED_STRETCHES.includes(ex) ? '30 sec' : '30 sec each side', rest: 0, part: 'cool' });
  });

  const opener = warmupCardio(a);
  const warmup = (opener ? [opener] : []).concat(
    exercisesWithRole('mobility')
      .concat(['bird-dog', 'dead-bug', 'glute-bridge'])
      .filter((id) => usable(id, a))
      .map((ex) => ({ ex, sets: 1, reps: EACH_SIDE.includes(ex) ? '10 each side' : '10', rest: 0 })),
  );

  const loads = {};
  for (const item of [...warmup, ...days.flatMap((d) => d.items)]) {
    const load = scaledLoad(item.ex, a);
    if (load) loads[item.ex] = load;
  }
  // A day with no strength exercise at all is dropped rather than left as stretches only.
  const kept = days.filter((d) => d.strength > 0).map(({ strength: _strength, ...d }) => d);
  // stretches: the cool-downs saved here are the starting set; stretches.js changes them weekly.
  return { version: GENERATOR_VERSION, stretches: 'weekly', warmup, days: kept, notes: notes(a, kept), loads };
}
