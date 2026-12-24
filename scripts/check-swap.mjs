// Checks the exercise swap choices and the shared-card link code.
// Run with: npm run check
const imp = (p) => import(new URL('../src/features/' + p, import.meta.url).href);
const { alternatives, applySwaps } = await imp('workout/swap.js');
const { usable } = await imp('generator/workout-generator.js');
const { traitsOf, stressOf } = await imp('exercise/exercise-meta.js');
const { EXERCISES } = await imp('exercise/exercises.js');
const { encodeCard, decodeCard, cleanCard } = await imp('share/share.js');

let n = 0;
const bad = [];
const check = (cond, msg) => {
  n++;
  if (!cond) bad.push(msg);
};
const unit = (id) => EXERCISES[id].unit ?? 'kg';
const weightOrReps = (u) => u === 'kg' || u === 'reps';
const ids = Object.keys(EXERCISES).filter((id) => traitsOf(id));
const base = { sex: 'male', age: 28, height_cm: 175, weight_kg: 75, goal: 'fat_loss', timeline_months: 6, experience: 'some', days_per_week: 4, session_minutes: 60, equipment: 'gym', injuries: [], health_flags: [], diet: 'nonveg', food_avoid: [] };

// 1. With a profile, every choice is one the plan generator itself would allow.
for (const equipment of ['gym', 'dumbbells', 'none'])
  for (const experience of ['new', 'some', 'active'])
    for (const injuries of [[], [{ area: 'knee', status: 'painful' }], [{ area: 'lower_back', status: 'mild' }], [{ area: 'shoulder', status: 'painful' }, { area: 'wrist', status: 'cleared' }]])
      for (const [age, health_flags] of [[28, []], [68, []], [35, ['pregnant']], [45, ['heart']]]) {
        const answers = { ...base, equipment, experience, injuries, age, health_flags };
        const painful = injuries.filter((i) => i.status === 'painful').map((i) => i.area);
        for (const id of ids) {
          const taken = ids.slice(0, 5);
          const out = alternatives(id, { answers, taken });
          const tag = `${id} ${JSON.stringify({ equipment, experience, injuries, age, health_flags })}`;
          check(out.length <= 4, `more than 4 choices: ${tag}`);
          check(new Set(out.map((o) => o.id)).size === out.length, `repeated choice: ${tag}`);
          for (const o of out) {
            check(o.id !== id && !taken.includes(o.id), `offers itself or a taken exercise: ${o.id} for ${tag}`);
            check(usable(o.id, answers), `not allowed for this person: ${o.id} for ${tag}`);
            check(!stressOf(o.id).some((a) => painful.includes(a)), `loads a painful area: ${o.id} for ${tag}`);
            check(unit(o.id) === unit(id) || (weightOrReps(unit(o.id)) && weightOrReps(unit(id))), `different kind of set: ${o.id} for ${tag}`);
            const loaded = injuries.some((i) => stressOf(o.id).includes(i.area));
            check(!!o.caution === loaded, `caution wrong: ${o.id} for ${tag}`);
          }
          // A choice with a caution never comes before one without.
          const firstCaution = out.findIndex((o) => o.caution);
          check(firstCaution < 0 || out.slice(firstCaution).every((o) => o.caution), `caution listed before a safe choice: ${tag}`);
        }
      }

// 2. Without a profile (a hand-made plan), choices still exist and carry cautions.
const noProfile = alternatives('leg-press', { injuries: [{ area: 'lower_back' }] });
check(noProfile.length > 0, 'leg press has no choices without a profile');
check(noProfile[0].caution === '', 'first leg press choice loads the lower back');
check(alternatives('lat-pulldown')[0].id === 'wide-pulldown', 'lat pulldown: closest machine is not first');
check(alternatives('not-an-exercise').length === 0, 'unknown exercise returns choices');

// 3. Applying swaps changes only the swapped item and keeps its sets, reps and rest.
const items = [{ ex: 'lat-pulldown', sets: 4, reps: '8–10', rest: 90 }, { ex: 'db-curl', sets: 3, reps: '10–12', rest: 60 }];
const swapped = applySwaps(items, { 'lat-pulldown': 'wide-pulldown', 'db-curl': 'no-such-exercise' });
check(swapped[0].ex === 'wide-pulldown' && swapped[0].from === 'lat-pulldown' && swapped[0].sets === 4 && swapped[0].reps === '8–10' && swapped[0].rest === 90, 'swap did not keep the prescription');
check(swapped[1] === items[1], 'swap to an unknown exercise was applied');
check(items[0].ex === 'lat-pulldown', 'applySwaps changed the plan itself');
check(applySwaps(items, {})[0] === items[0], 'no swaps should return the same items');

// 4. Shared card: what goes in comes out, and anything else is refused or cut down.
const recap = { date: '2026-12-14', sets: 22, volume: 5432.4, exercises: [{ ex: 'a', best: true, value: 85, measure: 'kg' }, { ex: 'b', best: false, value: 10, measure: 'reps' }, { ex: 'c', best: true, value: 45, measure: 'reps' }] };
const code = encodeCard({ name: 'Asha', recap, load: { chest: 8, arms: 4, legs: 0 }, nameOf: (e) => ({ a: 'Incline press', c: 'Plank' })[e], valueOf: (b) => `${b.value} ${b.measure === 'kg' ? 'kg' : 'sec'}` });
const card = decodeCard(code);
check(/^[\w-]+$/.test(code), 'link code has characters that need escaping');
check(card.name === 'Asha' && card.date === '2026-12-14' && card.sets === 22 && card.exercises === 3 && card.volume === 5432, 'card totals changed in the link');
check(JSON.stringify(card.bests) === JSON.stringify([['Incline press', '85 kg'], ['Plank', '45 sec']]), 'card bests changed in the link');
check(card.muscles.chest === 9 && card.muscles.arms === 5 && !('legs' in card.muscles), 'card muscles changed in the link');
check(decodeCard('not a code') === null && decodeCard('') === null && decodeCard('e30') === null, 'a damaged code was accepted');
const hostile = cleanCard({ n: '<img src=x onerror=alert(1)>'.repeat(5), d: '2026-12-14', s: 5e9, x: -3, k: 'lots', b: [['<script>', { a: 1 }], ['ok', 'x'.repeat(99)], 3, ['d', 'e'], ['f', 'g']], m: { chest: 99, tail: 5, __proto__: 1 } });
check(hostile.name.length === 30 && hostile.sets === 999 && hostile.exercises === 0 && hostile.volume === 0, 'out-of-range card values were kept');
check(hostile.bests.length <= 3 && hostile.bests.every(([a, b]) => a.length <= 40 && b.length <= 16), 'oversized bests were kept');
check(JSON.stringify(hostile.muscles) === '{"chest":9}', 'unknown muscle regions were kept');
check(cleanCard({ d: 'yesterday', s: 3 }) === null && cleanCard({ d: '2026-12-14', s: 0 }) === null && cleanCard(null) === null, 'an empty card was accepted');

console.log(`swap and share checks: ${n}, failures: ${bad.length}`);
for (const b of bad.slice(0, 20)) console.log('  ' + b);
process.exit(bad.length ? 1 : 0);
