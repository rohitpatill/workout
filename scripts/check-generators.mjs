// Runs the generators over a grid of profiles and checks the rules hold for every one.
// Run with: npm run check
const imp = (p) => import(new URL('../src/features/' + p, import.meta.url).href);
const { generateWorkout } = await imp('generator/workout-generator.js');
const { generateDiet } = await imp('generator/diet-generator.js');
const { traitsOf, stressOf, hasTag } = await imp('exercise/exercise-meta.js');
const { EXERCISES } = await imp('exercise/exercises.js');

const base = { sex: 'male', age: 28, height_cm: 175, weight_kg: 75, goal: 'fat_loss', timeline_months: 6, experience: 'some', days_per_week: 4, session_minutes: 60, equipment: 'gym', injuries: [], health_flags: [], diet: 'nonveg', food_avoid: [] };
const ALLOW = { gym: ['gym', 'dumbbells', 'none'], dumbbells: ['dumbbells', 'none'], none: ['none'] };
const LIMIT = { 30: 4, 45: 5, 60: 7, 90: 8 };
let n = 0;
const bad = [];
const check = (cond, msg, a) => { if (!cond) bad.push(msg + ' | ' + JSON.stringify(a)); };

for (const days_per_week of [2, 3, 4, 5, 6])
  for (const session_minutes of [30, 45, 60, 90])
    for (const equipment of ['gym', 'dumbbells', 'none'])
      for (const experience of ['new', 'some', 'returning', 'active'])
        for (const sex of ['male', 'female', 'unspecified'])
          for (const injuries of [[], [{ area: 'knee', side: 'left', status: 'painful' }], [{ area: 'lower_back', status: 'cleared' }], [{ area: 'shoulder', side: 'both', status: 'painful' }, { area: 'wrist', side: 'right', status: 'mild' }]])
            for (const [goal, focus] of [['fat_loss', 'balanced'], ['muscle_gain', 'lower'], ['muscle_gain', 'upper'], ['general_fitness', 'lower']]) {
              const a = { ...base, days_per_week, session_minutes, equipment, experience, sex, injuries, goal, focus, weight_kg: sex === 'female' ? 60 : 85 };
              const w = generateWorkout(a);
              n++;
              const painful = injuries.filter((i) => i.status === 'painful').map((i) => i.area);
              for (const d of w.days) {
                const lifts = d.items.filter((i) => !['cardio', 'stretch'].includes(traitsOf(i.ex).role));
                check(lifts.length <= LIMIT[session_minutes], `too many exercises (${lifts.length})`, a);
                check(new Set(d.items.map((i) => i.ex)).size === d.items.length, 'duplicate exercise in a day', a);
                for (const i of d.items) {
                  check(EXERCISES[i.ex], 'unknown exercise ' + i.ex, a);
                  check(ALLOW[equipment].includes(traitsOf(i.ex).needs), `equipment broken: ${i.ex}`, a);
                  check(!stressOf(i.ex).some((s) => painful.includes(s)), `painful area loaded: ${i.ex}`, a);
                  check(traitsOf(i.ex).role !== 'stretch' || d.items.indexOf(i) >= lifts.length, 'stretch before the work: ' + i.ex, a);
                  check(i.sets >= 1 && i.sets <= 5 && typeof i.reps === 'string' && i.reps.length, 'bad prescription ' + i.ex, a);
                }
              }
              for (const i of w.warmup) check(!stressOf(i.ex).some((s) => painful.includes(s)), `painful area in warm-up: ${i.ex}`, a);
              for (const [ex, l] of Object.entries(w.loads)) if (l.kg) check(l.kg[0] >= 0 && l.kg[1] > l.kg[0] && l.kg[1] <= 200, `bad load ${ex} ${l.kg}`, a);
              check(w.days.length <= days_per_week, 'too many days', a);
              if (equipment === 'gym' && !painful.length && focus !== 'balanced') {
                const LOWER = ['squat', 'single_leg', 'quad_iso', 'hamstring', 'hinge', 'glute', 'calf'];
                const UPPER = ['push', 'push_incline', 'fly', 'press_overhead', 'pull_down', 'row', 'delt_side', 'delt_rear', 'biceps', 'triceps'];
                const count = (roles) => w.days.flatMap((d) => d.items).filter((i) => roles.includes(traitsOf(i.ex).role)).length;
                const [more, less] = focus === 'lower' ? [count(LOWER), count(UPPER)] : [count(UPPER), count(LOWER)];
                check(more >= less, `focus ${focus} not reflected (${more} vs ${less})`, a);
              }
              if (equipment === 'gym' && !painful.length) check(w.days.length === days_per_week && w.days.every((d) => d.items.length >= Math.min(4, LIMIT[session_minutes])), 'thin gym day', a);
            }

// ---------- health, age, body size and every injury area ----------
// Second grid: what each health tick, age band, body size and injury status must rule out,
// and that a plan still has enough in it afterwards.
const RULED_OUT = {
  pregnant: ['supine', 'prone', 'impact', 'intense', 'belly_load', 'hang', 'head_down', 'balance'],
  heart: ['impact', 'intense', 'hang', 'head_down'],
  blood_pressure: ['intense', 'head_down'],
  dizziness: ['impact', 'intense', 'hang', 'head_down', 'balance'],
  surgery: ['impact', 'intense', 'hang'],
};
const CAREFUL = Object.keys(RULED_OUT);
const NOTE_WORD = { heart: 'Heart condition', blood_pressure: 'High blood pressure', diabetes: 'Diabetes', pregnant: 'Pregnant', surgery: 'Recent surgery', dizziness: 'Dizziness', other: 'condition a doctor is treating' };
const AREAS = ['lower_back', 'neck', 'shoulder', 'elbow', 'wrist', 'hip', 'knee', 'ankle'];
const PULL = ['pull_down', 'row', 'delt_rear'];
const PUSH = ['push', 'push_incline', 'press_overhead', 'fly'];
const LEGS = ['squat', 'single_leg', 'quad_iso', 'hamstring', 'hinge', 'glute'];
const BODIES = [
  { age: 28, height_cm: 175, weight_kg: 75 },
  { age: 70, height_cm: 165, weight_kg: 70 },
  { age: 17, height_cm: 170, weight_kg: 60 },
  { age: 40, height_cm: 165, weight_kg: 110 }, // BMI 40
  { age: 62, height_cm: 160, weight_kg: 85 }, // BMI 33
];
const FLAG_SETS = [[], ['heart'], ['blood_pressure'], ['diabetes'], ['pregnant'], ['surgery'], ['dizziness'], ['other'], ['heart', 'blood_pressure', 'diabetes'], ['pregnant', 'dizziness']];
const INJURY_SETS = [[], ...AREAS.flatMap((area) => ['cleared', 'mild', 'painful'].map((status) => [{ area, side: 'both', status }]))];
let h = 0;
const thin = {};

for (const equipment of ['gym', 'dumbbells', 'none'])
  for (const experience of ['new', 'some', 'returning', 'active'])
    for (const days_per_week of [3, 5])
      for (const session_minutes of [30, 60])
        for (const body of BODIES)
          for (const health_flags of FLAG_SETS)
            for (const injuries of INJURY_SETS)
              for (const [goal, sex] of [['fat_loss', 'female'], ['muscle_gain', 'male']]) {
                if (health_flags.includes('pregnant') && sex !== 'female') continue;
                const a = { ...base, ...body, equipment, experience, days_per_week, session_minutes, health_flags, injuries, goal, sex, focus: 'balanced' };
                const w = generateWorkout(a);
                h++;
                const bmi = a.weight_kg / (a.height_cm / 100) ** 2;
                const banned = new Set(health_flags.flatMap((f) => RULED_OUT[f] ?? []));
                if (a.age >= 65 || bmi >= 35) banned.add('impact');
                if (bmi >= 35) banned.add('body_lift');
                const careful = health_flags.some((f) => CAREFUL.includes(f));
                const gentle = careful || a.age >= 65 || a.age < 18;
                const painful = injuries.filter((i) => i.status === 'painful').map((i) => i.area);
                const mild = injuries.filter((i) => i.status === 'mild').map((i) => i.area);
                const all = [...w.warmup, ...w.days.flatMap((d) => d.items)];
                for (const i of all) {
                  const t = traitsOf(i.ex);
                  check(EXERCISES[i.ex] && t, 'unknown exercise ' + i.ex, a);
                  check(ALLOW[equipment].includes(t.needs), `equipment broken: ${i.ex}`, a);
                  check(!stressOf(i.ex).some((s) => painful.includes(s)), `painful area loaded: ${i.ex}`, a);
                  for (const tag of banned) check(!hasTag(i.ex, tag), `${tag} exercise given despite health or body rule: ${i.ex}`, a);
                  if (t.technical) check(experience !== 'new' && !careful && !(a.age >= 65 && experience !== 'active') && !stressOf(i.ex).some((s) => mild.includes(s)), `technical lift given: ${i.ex}`, a);
                  if (gentle) check(i.sets <= 3 && !(w.loads[i.ex]?.kg && /^8–10/.test(i.reps)), `heavy set in a careful plan: ${i.ex} ${i.sets}x${i.reps}`, a);
                  if (careful && i.rest) check(i.rest >= 75 || ['cardio'].includes(t.role), `short rest in a careful plan: ${i.ex} ${i.rest}`, a);
                }
                // Warm-up, cardio and cool-down: easy cardio opens the warm-up, nothing hard
                // comes before the weights, and each session ends cardio first, stretches last.
                check(w.version === 2, 'plan version', a);
                for (const i of w.warmup) check(!hasTag(i.ex, 'intense') && !hasTag(i.ex, 'impact'), `hard move in the warm-up: ${i.ex}`, a);
                check(w.warmup.filter((i) => i.part === 'cardio').length <= 1 && w.warmup.every((i, k) => !i.part || k === 0), 'warm-up cardio is not the single first item', a);
                if (!painful.length) check(w.warmup[0]?.part === 'cardio' && traitsOf(w.warmup[0].ex).role === 'cardio', 'no cardio at the start of the warm-up', a);
                for (const d of w.days) {
                  const order = d.items.map((i) => ({ undefined: 0, cardio: 1, cool: 2 })[i.part]);
                  check(order.every((x, k) => x !== undefined && (k === 0 || x >= order[k - 1])), `session out of order: ${d.items.map((i) => i.part ?? 'main').join(',')}`, a);
                  check(d.items.every((i) => (i.part === 'cool') === (traitsOf(i.ex).role === 'stretch') && (i.part !== 'cardio' || traitsOf(i.ex).role === 'cardio')), 'part does not match the exercise', a);
                  if (!painful.length) check(d.items.some((i) => i.part === 'cool'), 'no cool-down', a);
                }
                for (const f of health_flags) check(w.notes.some((x) => x.includes(NOTE_WORD[f])), `no note for ${f}`, a);
                for (const i of injuries) if (i.status !== 'cleared') check(w.notes.some((x) => x.includes(i.area.replace('_', ' '))), `no note for ${i.status} ${i.area}`, a);
                for (const d of w.days) check(new Set(d.items.map((i) => i.ex)).size === d.items.length, 'duplicate exercise in a day', a);
                for (const [ex, l] of Object.entries(w.loads)) if (l.kg) check(l.kg[0] >= 0 && l.kg[1] > l.kg[0] && l.kg[1] <= 200, `bad load ${ex} ${l.kg}`, a);

                // Enough left in the plan. With nothing painful, every day is a full session
                // and the week trains pushing, pulling and legs, whatever the equipment.
                const lifts = (d) => d.items.filter((i) => !['cardio', 'stretch'].includes(traitsOf(i.ex).role)).length;
                const roles = new Set(all.map((i) => traitsOf(i.ex).role)); // warm-up core work counts
                const want = Math.min(4, LIMIT[session_minutes]);
                const where = `${equipment} ${health_flags.join('+') || 'healthy'} ${injuries.map((i) => i.status + ' ' + i.area).join() || 'no injury'}`;
                if (!painful.length) {
                  check(w.days.length === days_per_week, `day dropped (${w.days.length} of ${days_per_week})`, a);
                  check(w.days.every((d) => lifts(d) >= want), 'thin day', a);
                  for (const [name, set] of [['pulling', PULL], ['pushing', PUSH], ['legs', LEGS]]) check(set.some((r) => roles.has(r)), `no ${name} in the week`, a);
                  check(roles.has('core'), 'no core in the week', a);
                  if (goal === 'fat_loss' && session_minutes >= 45) check(roles.has('cardio'), 'fat-loss plan without cardio', a);
                } else {
                  check(w.days.length >= 1, 'no training day at all', a);
                  const least = Math.min(...w.days.map(lifts));
                  if (w.days.length < days_per_week || least < 3) thin[where] = `${w.days.length} days, thinnest ${least}`;
                }
              }

let m = 0;
for (const diet of ['nonveg', 'egg', 'veg', 'vegan'])
  for (const food_avoid of [[], ['dairy'], ['gluten'], ['soy', 'eggs'], ['dairy', 'peanuts', 'tree_nuts', 'fish'], ['dairy', 'eggs', 'peanuts', 'tree_nuts', 'fish', 'gluten', 'soy']])
    for (const [sex, weight_kg, height_cm] of [['male', 100, 188], ['male', 62, 168], ['female', 55, 160], ['female', 90, 165], ['unspecified', 70, 172]])
      for (const goal of ['fat_loss', 'muscle_gain', 'recomposition', 'general_fitness'])
        for (const age of [17, 30, 60]) {
          const a = { ...base, diet, food_avoid, sex, weight_kg, height_cm, goal, age, health_flags: [] };
          const d = generateDiet(a);
          m++;
          const kcal = d.meals.reduce((s, x) => s + x.kcal, 0);
          const text = d.meals.flatMap((x) => x.items).join(' | ').toLowerCase();
          check(d.targets.kcal >= 1300 && d.targets.kcal <= 4500, `kcal target ${d.targets.kcal}`, a);
          check(Math.abs(kcal - d.targets.kcal) / d.targets.kcal < 0.12, `meals ${kcal} vs target ${d.targets.kcal}`, a);
          check(d.meals.every((x) => x.items.length), 'empty meal', a);
          const banned = { dairy: ['paneer', 'curd', 'yogurt', 'whey'], eggs: ['egg'], fish: ['fish'], gluten: ['roti', 'toast', 'oats'], soy: ['tofu', 'soya'], peanuts: ['peanut'], tree_nuts: ['almond'] };
          for (const f of food_avoid) for (const word of banned[f]) check(!text.includes(word), `avoided food present: ${word}`, a);
          if (diet !== 'nonveg') for (const word of ['chicken', 'fish']) check(!text.includes(word), `meat in ${diet}: ${word}`, a);
          if (diet === 'veg' || diet === 'vegan') check(!text.includes('egg'), `egg in ${diet}`, a);
          if (diet === 'vegan') for (const word of ['paneer', 'curd', 'yogurt', 'whey']) check(!text.includes(word), `dairy in vegan: ${word}`, a);
          if (age < 18 && goal === 'fat_loss') check(d.targets.noDeficit, 'deficit under 18', a);
        }

console.log(`workout profiles: ${n} + ${h} health and injury profiles, diet profiles: ${m}, failures: ${bad.length}`);
if (process.argv.includes('--thin')) console.log('plans made thin by a painful area:', thin);
const kinds = {};
for (const b of bad) { const k = b.split(' | ')[0].replace(/[\d.,]+/g, '#'); kinds[k] = (kinds[k] ?? 0) + 1; }
console.log(kinds);
const firstOf = {};
for (const b of bad) { const k = b.split(' | ')[0].replace(/[\d.,]+/g, '#'); firstOf[k] ??= b; }
console.log(Object.values(firstOf).slice(0, 12).join('\n'));

const show = (title, a) => {
  const w = generateWorkout(a); const d = generateDiet(a);
  console.log('\n== ' + title);
  for (const day of w.days) console.log(`${day.short} ${day.name} [${day.focus}]: ` + day.items.map((i) => `${i.ex} ${i.sets}x${i.reps}${w.loads[i.ex]?.kg ? ` @${w.loads[i.ex].kg.join('-')}` : ''}`).join('; '));
  console.log(`diet ${d.targets.kcal} kcal / ${d.targets.protein} g; meals sum ${d.meals.reduce((s, x) => s + x.kcal, 0)} kcal / ${d.meals.reduce((s, x) => s + x.p, 0)} g`);
  for (const x of d.meals) console.log(`  ${x.name} (${x.kcal}, ${x.p}g): ${x.items.join(' + ')}`);
};
show('Beginner woman, 3 days, gym, veg, knee painful', { ...base, sex: 'female', age: 32, height_cm: 162, weight_kg: 64, experience: 'new', days_per_week: 3, session_minutes: 45, diet: 'veg', injuries: [{ area: 'knee', side: 'left', status: 'painful' }], goal: 'fat_loss' });
show('Active man, 6 days, gym, muscle gain', { ...base, weight_kg: 78, experience: 'active', days_per_week: 6, session_minutes: 60, goal: 'muscle_gain' });
show('No equipment, 3 days, vegan, no soy', { ...base, equipment: 'none', days_per_week: 3, session_minutes: 30, diet: 'vegan', food_avoid: ['soy'], goal: 'general_fitness' });
process.exitCode = bad.length ? 1 : 0;
