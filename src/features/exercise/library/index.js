// Exercise batches added after the original gym set. Each batch file is plain data in the
// format described in docs/authoring-exercises.md. To add a batch: write the file, import
// it here and add it to the list.
import { BATCH as barbell } from './barbell.js';
import { BATCH as bodyweight } from './bodyweight.js';
import { BATCH as conditioning } from './conditioning.js';
import { BATCH as homeLower } from './home-lower.js';
import { BATCH as homeUpper } from './home-upper.js';
import { BATCH as stretches } from './stretches.js';
import { BATCH as stretchesMore } from './stretches-more.js';

const BATCHES = [bodyweight, conditioning, stretches, homeUpper, homeLower, barbell, stretchesMore];

const merged = (key) => Object.assign({}, ...BATCHES.map((b) => b[key] ?? {}));

export const LIBRARY_EXERCISES = merged('exercises');
export const LIBRARY_LOADS = merged('loads');
export const LIBRARY_STRESS = merged('stress');
export const LIBRARY_TRAITS = merged('traits');

/** { groupId: [exercise ids] } across all batches. */
export const LIBRARY_GROUPS = BATCHES.reduce((out, b) => {
  for (const [group, ids] of Object.entries(b.groups ?? {})) out[group] = [...(out[group] ?? []), ...ids];
  return out;
}, {});
