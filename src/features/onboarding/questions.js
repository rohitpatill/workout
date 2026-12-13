// The onboarding questionnaire, as data. The screen in onboarding.view.js renders whatever
// is listed here, so adding or rewording a question is an edit to this file only. Stored
// values must match the checks in supabase/migrations/0002_fitness_profiles.sql.
//
// Field types: 'choice' (pick one), 'number', 'injuries', 'flags' (pick any). Every answer
// is a fixed choice or a number, never free text, so plans can be built from them by rule.
// An option is [value, label, optional description].

export const INJURY_AREAS = [
  // [value, label, has left / right side]
  ['lower_back', 'Lower back', false],
  ['neck', 'Neck', false],
  ['shoulder', 'Shoulder', true],
  ['elbow', 'Elbow', true],
  ['wrist', 'Wrist', true],
  ['hip', 'Hip', true],
  ['knee', 'Knee', true],
  ['ankle', 'Ankle', true],
];

export const INJURY_SIDES = [
  ['left', 'Left'],
  ['right', 'Right'],
  ['both', 'Both'],
];

export const INJURY_STATUS = [
  ['cleared', 'Cleared to train', 'A doctor or physiotherapist said I can train'],
  ['mild', 'Mild, not checked', 'It bothers me sometimes'],
  ['painful', 'Painful now', 'It hurts during exercise or daily life'],
];

export const HEALTH_FLAGS = [
  ['heart', 'Heart condition or chest pain'],
  ['blood_pressure', 'High blood pressure'],
  ['diabetes', 'Diabetes'],
  ['pregnant', 'Pregnant or gave birth recently'],
  ['surgery', 'Surgery in the last 6 months'],
  ['dizziness', 'Dizziness or fainting'],
  ['other', 'Another condition a doctor is treating'],
];

export const FOODS_TO_AVOID = [
  ['dairy', 'Milk and dairy'],
  ['eggs', 'Eggs'],
  ['peanuts', 'Peanuts'],
  ['tree_nuts', 'Other nuts (almonds, cashews, walnuts)'],
  ['fish', 'Fish and seafood'],
  ['gluten', 'Wheat and gluten'],
  ['soy', 'Soy'],
];

export const STEPS = [
  {
    id: 'basics',
    title: 'About you',
    intro: 'Used to estimate calories and starting weights.',
    fields: [
      { key: 'sex', type: 'choice', label: 'Sex', options: [['male', 'Male'], ['female', 'Female'], ['unspecified', 'Prefer not to say']] },
      { key: 'age', type: 'number', label: 'Age', unit: 'years', min: 16, max: 90, step: 1 },
      { key: 'height_cm', type: 'number', label: 'Height', unit: 'cm', min: 120, max: 230, step: 1 },
      { key: 'weight_kg', type: 'number', label: 'Weight', unit: 'kg', min: 30, max: 250, step: 0.1 },
    ],
  },
  {
    id: 'goal',
    title: 'Your goal',
    fields: [
      {
        key: 'goal',
        type: 'choice',
        label: 'What do you want most?',
        options: [
          ['fat_loss', 'Lose fat', 'Get leaner while keeping muscle'],
          ['muscle_gain', 'Build muscle', 'Get bigger and stronger'],
          ['recomposition', 'Both, slowly', 'Lose some fat and gain some muscle'],
          ['general_fitness', 'General fitness', 'Feel and move better'],
        ],
      },
      {
        key: 'focus',
        type: 'choice',
        label: 'Where do you want the most work?',
        options: [
          ['balanced', 'Whole body, evenly'],
          ['lower', 'Legs and glutes'],
          ['upper', 'Chest, back, shoulders and arms'],
        ],
      },
      { key: 'target_weight_kg', type: 'number', label: 'Target weight', unit: 'kg', min: 30, max: 250, step: 0.1, optional: true },
      { key: 'timeline_months', type: 'choice', label: 'Time frame', numeric: true, inline: true, options: [[3, '3 months'], [6, '6 months'], [12, '1 year']] },
    ],
  },
  {
    id: 'experience',
    title: 'Training experience',
    fields: [
      {
        key: 'experience',
        type: 'choice',
        label: 'Which describes you best?',
        options: [
          ['new', 'New to training', 'Little or no gym experience'],
          ['some', 'Some experience', 'Trained on and off and know the basic exercises'],
          ['returning', 'Coming back', 'Trained seriously before, returning after a break'],
          ['active', 'Training now', 'Training regularly for the last 6 months or more'],
        ],
      },
    ],
  },
  {
    id: 'schedule',
    title: 'Your schedule',
    fields: [
      { key: 'days_per_week', type: 'choice', label: 'Days per week', numeric: true, inline: true, options: [[2, '2'], [3, '3'], [4, '4'], [5, '5'], [6, '6']] },
      { key: 'session_minutes', type: 'choice', label: 'Time per session', numeric: true, inline: true, options: [[30, '30 min'], [45, '45 min'], [60, '60 min'], [90, '90 min']] },
    ],
  },
  {
    id: 'equipment',
    title: 'Equipment',
    fields: [
      {
        key: 'equipment',
        type: 'choice',
        label: 'What can you train with?',
        options: [
          ['gym', 'Full gym', 'Machines, cables, barbells and dumbbells'],
          ['dumbbells', 'Dumbbells at home', 'A pair of dumbbells and some floor space'],
          ['none', 'No equipment', 'Bodyweight exercises and stretching only'],
        ],
      },
    ],
  },
  {
    id: 'injuries',
    title: 'Injuries and pain',
    intro: 'Tap any area that is injured or gives you trouble. Leave everything off if none.',
    fields: [{ key: 'injuries', type: 'injuries' }],
  },
  {
    id: 'health',
    title: 'Health check',
    intro: 'Tick anything that applies to you. Leave everything off if none.',
    fields: [{ key: 'health_flags', type: 'flags', options: HEALTH_FLAGS }],
  },
  {
    id: 'diet',
    title: 'Food',
    fields: [
      {
        key: 'diet',
        type: 'choice',
        label: 'What do you eat?',
        options: [
          ['nonveg', 'Non-vegetarian', 'Meat, fish, eggs and dairy'],
          ['egg', 'Eggetarian', 'Vegetarian plus eggs'],
          ['veg', 'Vegetarian', 'No meat, fish or eggs'],
          ['vegan', 'Vegan', 'No animal products'],
        ],
      },
      { key: 'food_avoid', type: 'flags', label: 'Allergies or foods you avoid', hint: 'Tick any that apply. Leave everything off if none.', options: FOODS_TO_AVOID },
    ],
  },
];

export const DEFAULTS = { focus: 'balanced', injuries: [], health_flags: [], food_avoid: [] };
