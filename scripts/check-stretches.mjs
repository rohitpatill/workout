// Checks the weekly cool-down stretches: only plans marked for them change, only the
// stretches change, nobody gets one their injuries or health rule out, and they do vary.
//
//   node scripts/check-stretches.mjs
const imp = (p) => import(new URL('../src/features/' + p, import.meta.url).href);
const { generateWorkout, limits } = await imp('generator/workout-generator.js');
const { stretchesFor, weekNumber, withWeeklyStretches } = await imp('generator/stretches.js');
const { EXERCISES } = await imp('exercise/exercises.js');
const { exercisesWithRole, hasTag, stressOf, traitsOf } = await imp('exercise/exercise-meta.js');
const { DEFAULT_PLAN } = await imp('workout/default-plan.js');

let checks = 0;
const bad = [];
const ok = (cond, msg) => {
  checks++;
  if (!cond) bad.push(msg);
};
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const base = { sex: 'male', age: 28, height_cm: 175, weight_kg: 75, goal: 'fat_loss', focus: 'balanced', experience: 'some', days_per_week: 4, session_minutes: 60, equipment: 'gym', injuries: [], health_flags: [], diet: 'nonveg', food_avoid: [] };
const INJURIES = [[], ...['lower_back', 'neck', 'shoulder', 'elbow', 'wrist', 'hip', 'knee', 'ankle'].flatMap((area) => ['cleared', 'mild', 'painful'].map((status) => [{ area, status }])), [{ area: 'knee', status: 'painful' }, { area: 'shoulder', status: 'mild' }, { area: 'lower_back', status: 'cleared' }]];
const HEALTH = [[], ['pregnant'], ['heart'], ['blood_pressure'], ['dizziness'], ['surgery'], ['diabetes']];

let kept = 0;
let sessions = 0;
for (const experience of ['new', 'active'])
  for (const days_per_week of [2, 4, 6])
    for (const session_minutes of [30, 60])
      for (const injuries of INJURIES)
        for (const health_flags of HEALTH)
          for (const age of [28, 70]) {
            const a = { ...base, experience, days_per_week, session_minutes, injuries, health_flags, age };
            const plan = generateWorkout(a);
            const before = JSON.stringify(plan);
            const allowed = stretchesFor(a);
            const banned = [...limits(a).avoid];
            plan.days.forEach((d, nth) => {
              for (let week = 0; week < 12; week++) {
                const out = withWeeklyStretches(d.items, a, week, nth);
                sessions++;
                if (out === d.items) {
                  kept++;
                  continue;
                }
                ok(same(out.filter((i) => i.part !== 'cool'), d.items.filter((i) => i.part !== 'cool')), 'something other than a stretch changed');
                ok(out.length === d.items.length && new Set(out.map((i) => i.ex)).size === out.length, 'a stretch is missing or doubled');
                for (const i of out.filter((x) => x.part === 'cool')) {
                  ok(EXERCISES[i.ex] && traitsOf(i.ex).role === 'stretch' && allowed.includes(i.ex), `not a stretch for this person: ${i.ex}`);
                  ok(!stressOf(i.ex).some((s) => injuries.some((x) => x.area === s)), `loads an injured area: ${i.ex}`);
                  ok(!banned.some((tag) => hasTag(i.ex, tag)), `ruled out by health: ${i.ex}`);
                }
              }
            });
            ok(JSON.stringify(plan) === before, 'the saved plan was changed');
          }

// A healthy person sees everything over time, and no two weeks running are the same.
const plan = generateWorkout({ ...base, experience: 'active' });
const cool = (week, nth) => withWeeklyStretches(plan.days[nth].items, { ...base, experience: 'active' }, week, nth).filter((i) => i.part === 'cool').map((i) => i.ex);
const seen = new Set();
for (let week = 0; week < 12; week++)
  plan.days.forEach((_, nth) => {
    cool(week, nth).forEach((ex) => seen.add(ex));
    ok(!same(cool(week, nth), cool(week + 1, nth)), 'the same stretches two weeks running');
  });
const missing = exercisesWithRole('stretch').filter((ex) => !seen.has(ex));
ok(!missing.length, `never offered in 12 weeks: ${missing.join(', ')}`);
ok(!same(cool(3, 0), cool(3, 2)), 'two upper days in one week get the same stretches');
ok(cool(5, 1).every((ex, i) => ex === cool(5, 1)[i]), 'the same week gives the same stretches');

ok(plan.stretches === 'weekly', 'a new plan is not marked for weekly stretches');
ok(DEFAULT_PLAN.stretches === undefined, 'the original plan must not be marked');
ok(weekNumber('2026-12-21') === weekNumber('2026-12-27') && weekNumber('2026-12-28') === weekNumber('2026-12-27') + 1, 'a week runs Monday to Sunday');
ok(kept < sessions * 0.25, `too many sessions keep the saved stretches: ${kept} of ${sessions}`);

for (const msg of new Set(bad)) console.log(`✗ ${msg}`);
console.log(`stretches: ${checks} checks, ${bad.length} failures (${kept} of ${sessions} sessions keep the saved ones)`);
process.exitCode = bad.length ? 1 : 0;
