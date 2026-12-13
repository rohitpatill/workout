// Builds a day of eating from the onboarding answers by fixed rules. Pure functions only.
//
//   1. Calories: resting needs (Mifflin-St Jeor) x an activity factor from training days,
//      then adjusted for the goal, never below a safe floor.
//   2. Protein: grams per kg of a reference bodyweight, higher when losing fat.
//   3. Five meals share the calories and protein. For each meal the first food that fits
//      the diet type and the "foods to avoid" list is used, and its amount is sized to the
//      meal's share.
//
// Food values are typical figures per 100 g (or per piece) and are approximate.

// kcal and protein per 100 g, or per piece when `piece` is set.
// diets: which diet types may eat it. avoid: the "foods to avoid" choice that rules it out.
const ALL = ['nonveg', 'egg', 'veg', 'vegan'];
const FOODS = {
  chicken: { name: 'chicken breast, cooked weight', kcal: 165, p: 31, diets: ['nonveg'], max: 250, round: 10 },
  fish: { name: 'fish, cooked weight', kcal: 130, p: 24, diets: ['nonveg'], avoid: 'fish', max: 250, round: 10 },
  eggs: { name: 'whole egg', plural: 'whole eggs', piece: true, kcal: 70, p: 6, diets: ['nonveg', 'egg'], avoid: 'eggs', max: 5 },
  paneer: { name: 'paneer', kcal: 290, p: 18, diets: ['nonveg', 'egg', 'veg'], avoid: 'dairy', max: 150, round: 10 },
  tofu: { name: 'firm tofu', kcal: 145, p: 15, diets: ALL, avoid: 'soy', max: 250, round: 10 },
  soya: { name: 'soya chunks, dry weight', kcal: 345, p: 52, diets: ALL, avoid: 'soy', max: 60, round: 5 },
  chana: { name: 'cooked chickpeas or rajma', kcal: 150, p: 8.5, diets: ALL, max: 250, round: 10 },
  besan: { name: 'besan (gram flour) for chilla, dry weight', kcal: 360, p: 22, diets: ALL, max: 100, round: 10 },
  curd: { name: 'Greek yogurt or thick curd', kcal: 75, p: 8, diets: ['nonveg', 'egg', 'veg'], avoid: 'dairy', max: 300, round: 50 },
  roastedChana: { name: 'roasted chana', kcal: 370, p: 20, diets: ALL, max: 60, round: 10 },
  whey: { name: 'scoop whey protein in water', plural: 'scoops whey protein in water', piece: true, kcal: 120, p: 24, diets: ['nonveg', 'egg', 'veg'], avoid: 'dairy', max: 2 },
  plantProtein: { name: 'scoop pea protein in water', plural: 'scoops pea protein in water', piece: true, kcal: 120, p: 21, diets: ALL, max: 2 },
  rice: { name: 'cooked rice', kcal: 130, p: 2.7, diets: ALL, max: 350, round: 25 },
  roti: { name: 'roti', plural: 'rotis', piece: true, kcal: 110, p: 3.5, diets: ALL, avoid: 'gluten', max: 4 },
  oats: { name: 'oats, dry weight, cooked in water', kcal: 380, p: 13, diets: ALL, avoid: 'gluten', max: 100, round: 10 },
  toast: { name: 'slice whole-wheat toast', plural: 'slices whole-wheat toast', piece: true, kcal: 80, p: 3.5, diets: ALL, avoid: 'gluten', max: 4 },
  poha: { name: 'poha (rice flakes), dry weight', kcal: 350, p: 6.5, diets: ALL, max: 100, round: 10 },
  almonds: { name: 'almonds', kcal: 580, p: 21, diets: ALL, avoid: 'tree_nuts', max: 30, round: 10 },
  peanuts: { name: 'peanuts', kcal: 570, p: 25, diets: ALL, avoid: 'peanuts', max: 30, round: 10 },
  seeds: { name: 'pumpkin or sunflower seeds', kcal: 570, p: 28, diets: ALL, max: 30, round: 10 },
};

// Fixed sides: [text, kcal, protein]
const FRUIT = ['1 fruit (banana, apple or orange)', 100, 1];
const BANANA = ['1 banana', 100, 1];
const DAL = ['Small bowl of dal', 120, 7];
const SALAD = ['Large salad', 40, 2];
const VEG = ['Cooked vegetables (1 tsp oil)', 90, 3];

// For each meal: its share of the day, the protein and carb foods to try in order, sides,
// and a fixed second food for the snack.
const MEALS = [
  { id: 'breakfast', name: 'Breakfast', kcal: 0.24, p: 0.17, protein: ['eggs', 'paneer', 'tofu', 'besan'], carb: ['oats', 'toast', 'poha'], sides: [FRUIT] },
  { id: 'lunch', name: 'Lunch', kcal: 0.3, p: 0.33, protein: ['chicken', 'fish', 'eggs', 'paneer', 'soya', 'tofu', 'chana'], carb: ['rice', 'roti'], sides: [DAL, SALAD] },
  { id: 'gym', name: 'Before or after training', kcal: 0.09, p: 0.13, protein: ['whey', 'plantProtein'], carb: [], sides: [BANANA] },
  { id: 'snack', name: 'Snack', kcal: 0.13, p: 0.09, protein: ['curd', 'roastedChana'], carb: [], extra: ['almonds', 'peanuts', 'seeds'], sides: [] },
  { id: 'dinner', name: 'Dinner', kcal: 0.24, p: 0.28, protein: ['fish', 'chicken', 'paneer', 'tofu', 'eggs', 'soya', 'chana'], carb: ['roti', 'rice'], sides: [VEG] },
];

const allowed = (key, a) => FOODS[key].diets.includes(a.diet) && !a.food_avoid.includes(FOODS[key].avoid);
const firstAllowed = (keys, a, not) => keys.find((k) => k !== not && allowed(k, a)) ?? keys.find((k) => allowed(k, a)) ?? null;

// Amount of a food that gives `want` of a nutrient, rounded to a sensible portion.
// capScale stretches the largest allowed portion for people with high calorie needs.
function portion(key, want, per, capScale = 1) {
  const f = FOODS[key];
  const max = f.piece ? Math.round(f.max * capScale) : Math.round((f.max * capScale) / f.round) * f.round;
  if (f.piece) return Math.min(max, Math.max(1, Math.round(want / f[per])));
  const grams = (want / f[per]) * 100;
  return Math.min(max, Math.max(f.round, Math.round(grams / f.round) * f.round));
}
const unitOf = (key) => (FOODS[key].piece ? 1 : FOODS[key].round);
const kcalOf = (key, amount) => (FOODS[key].piece ? amount : amount / 100) * FOODS[key].kcal;
const proteinOf = (key, amount) => (FOODS[key].piece ? amount : amount / 100) * FOODS[key].p;
function describe(key, amount) {
  const f = FOODS[key];
  if (f.piece) return `${amount} ${amount === 1 ? f.name : f.plural}`;
  if (key === 'rice') return `${amount} g ${f.name} (about ${+(amount / 200).toFixed(1)} cup${amount > 200 ? 's' : ''})`;
  return `${amount} g ${f.name}`;
}

// ---------- targets ----------

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

export function targetsFor(a) {
  const sexTerm = a.sex === 'male' ? 5 : a.sex === 'female' ? -161 : -78;
  const resting = 10 * a.weight_kg + 6.25 * a.height_cm - 5 * a.age + sexTerm;
  const activity = a.days_per_week >= 6 ? 1.6 : a.days_per_week >= 4 ? 1.5 : 1.4;
  const maintenance = resting * activity;
  // No calorie deficit for people under 18 or pregnant, whatever goal was picked.
  const noDeficit = a.age < 18 || a.health_flags.includes('pregnant');
  const change = { fat_loss: -0.2, recomposition: -0.08, general_fitness: 0, muscle_gain: 0.1 }[a.goal];
  const floor = a.sex === 'male' ? 1600 : a.sex === 'female' ? 1300 : 1450;
  const kcal = Math.max(floor, Math.round((maintenance * (1 + (noDeficit ? Math.max(0, change) : change))) / 50) * 50);
  // Protein is set from a lean reference weight so it does not balloon at high bodyweight.
  const reference = Math.min(a.weight_kg, (a.height_cm - 100) * 1.1);
  const protein = Math.round((reference * (a.goal === 'general_fitness' ? 1.6 : 2)) / 5) * 5;
  const goal = a.target_weight_kg ? [a.target_weight_kg - 1, a.target_weight_kg + 1] : a.goal === 'fat_loss' ? [a.weight_kg * 0.9, a.weight_kg * 0.95] : a.goal === 'muscle_gain' ? [a.weight_kg + 2, a.weight_kg + 5] : [a.weight_kg - 2, a.weight_kg + 2];
  return {
    kcal,
    protein,
    waterGlasses: clamp(Math.round((a.weight_kg * 35) / 250), 8, 16),
    glassMl: 250,
    weightFrom: a.weight_kg,
    weightGoal: goal.map((w) => Math.round(w)),
    noDeficit,
  };
}

// ---------- meals ----------

export function generateDiet(a) {
  const targets = targetsFor(a);
  // Bigger eaters get bigger rice, roti and oats portions rather than more meals.
  const carbScale = clamp(targets.kcal / 2400, 0.8, 1.6);
  let lunchProtein = null;
  const meals = MEALS.map((m) => {
    const sideKcal = m.sides.reduce((sum, x) => sum + x[1], 0);
    const sideP = m.sides.reduce((sum, x) => sum + x[2], 0);
    const budget = targets.kcal * m.kcal - sideKcal;
    const wantP = targets.protein * m.p - sideP;

    // Main protein: the first allowed food whose portion fits the meal's calories; if none
    // fits, the one that gives the most protein per calorie. Dinner avoids repeating lunch.
    const options = m.protein.filter((k) => allowed(k, a));
    if (m.id === 'dinner' && options.length > 1) options.sort((x, y) => (x === lunchProtein) - (y === lunchProtein));
    const fits = (k) => kcalOf(k, portion(k, Math.max(4, wantP), 'p')) <= budget * 0.75;
    const proteinKey = options.find(fits) ?? options.slice().sort((x, y) => FOODS[x].kcal / FOODS[x].p - FOODS[y].kcal / FOODS[y].p)[0] ?? null;
    if (m.id === 'lunch') lunchProtein = proteinKey;
    const carbKey = firstAllowed(m.carb, a);
    const extraKey = m.extra ? firstAllowed(m.extra, a) : null;

    const sizeProtein = (want) => {
      if (!proteinKey) return 0;
      let amount = portion(proteinKey, Math.max(4, want), 'p');
      while (amount > unitOf(proteinKey) && kcalOf(proteinKey, amount) > budget * 0.9) amount -= unitOf(proteinKey);
      return amount;
    };
    let proteinAmount = sizeProtein(wantP);
    let carbAmount = 0;
    let extraAmount = 0;
    const sizeRest = () => {
      const afterProtein = budget - (proteinKey ? kcalOf(proteinKey, proteinAmount) : 0);
      extraAmount = extraKey && afterProtein > 60 ? portion(extraKey, afterProtein, 'kcal', carbScale) : 0;
      const left = afterProtein - (extraKey ? kcalOf(extraKey, extraAmount) : 0);
      carbAmount = carbKey && left > 40 ? portion(carbKey, left, 'kcal', carbScale) : 0;
    };
    // Size the carbs to the calories left, then re-size the protein food for the protein
    // the carbs already bring (but keep it the main part of the meal), then the carbs again.
    sizeRest();
    const already = (carbKey ? proteinOf(carbKey, carbAmount) : 0) + (extraKey ? proteinOf(extraKey, extraAmount) : 0);
    proteinAmount = sizeProtein(Math.max(wantP - already, wantP * 0.6));
    sizeRest();

    const sides = [...m.sides];
    const used = (proteinKey ? kcalOf(proteinKey, proteinAmount) : 0) + (extraKey ? kcalOf(extraKey, extraAmount) : 0) + (carbKey ? kcalOf(carbKey, carbAmount) : 0);
    // A training snack with calories to spare gets a second banana.
    if (m.id === 'gym' && budget - used > 80) sides.push(['1 more banana', 100, 1]);

    const parts = [[proteinKey, proteinAmount], [extraKey, extraAmount], [carbKey, carbAmount]].filter(([k, amount]) => k && amount > 0);
    const kcal = parts.reduce((sum, [k, amount]) => sum + kcalOf(k, amount), sides.reduce((sum, x) => sum + x[1], 0));
    const p = parts.reduce((sum, [k, amount]) => sum + proteinOf(k, amount), sides.reduce((sum, x) => sum + x[2], 0));
    return { id: m.id, name: m.name, kcal: Math.round(kcal / 10) * 10, p: Math.round(p), items: [...parts.map(([k, amount]) => describe(k, amount)), ...sides.map((x) => x[0])], swap: '' };
  });

  const rules = [
    'Amounts are a starting point. Weigh food for the first two weeks to learn the portions.',
    'Cook with about 1 tsp oil per meal: grilled, baked or lightly sautéed.',
    'Avoid sugary drinks and juice.',
    'Walk 8,000–10,000 steps a day and sleep 7 hours or more.',
    a.goal === 'fat_loss'
      ? 'If your weekly average weight drops less than 0.3 kg for two weeks, remove a little rice or one roti from lunch and dinner.'
      : a.goal === 'muscle_gain'
        ? 'If your weekly average weight is not rising after two weeks, add a little rice or one roti to lunch and dinner.'
        : 'Keep your weekly average weight steady; adjust rice or roti a little if it drifts.',
  ];
  if (targets.noDeficit) rules.unshift('Calories are set to maintain your weight, not to lose it. Ask a doctor before trying to lose weight.');
  const HEALTH_RULE = {
    other: 'A high-protein diet is not right for some conditions (kidney disease, for example). Check the protein target with your doctor.',
    blood_pressure: 'High blood pressure: keep added salt low, and go easy on pickles, papad and packaged snacks.',
    heart: 'Heart condition: have a doctor or dietitian approve this before following it.',
    pregnant: 'Pregnant or breastfeeding: you need extra energy and nutrients that this plan does not account for. Follow your doctor’s food advice over this plan.',
    diabetes: 'You reported diabetes. Have a doctor or dietitian approve this before following it, and spread the rice, roti and fruit across the day as shown.',
  };
  for (const [flag, text] of Object.entries(HEALTH_RULE)) if (a.health_flags.includes(flag)) rules.unshift(text);
  const got = meals.reduce((s, m) => s + m.p, 0);
  if (got < targets.protein * 0.85) rules.push('This plan falls short of the protein target with the foods you eat. A second protein shake closes most of the gap.');

  return { targets, meals, rules, supplements: [] };
}
