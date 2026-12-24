// Reads and saves the signed-in user's onboarding answers (table fitness_profiles).
// The database only lets an approved user read or write their own row.
import { cloud, cloudEnabled } from '../../shared/cloud.js';

// undefined = not loaded yet, null = the user has not answered, object = their answers
let answers;
// True when loading failed (for example offline): the app opens rather than blocking.
let unavailable = false;
// Set once the answers have come from the server in this visit.
let fresh = false;

// The person's own answers, kept on the device so diet targets and starting weights are
// right with no signal. Removed at sign-out.
const KEY = 'forge.answers';
function keep(userId) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ userId, answers }));
  } catch {
    /* storage unavailable */
  }
}
/** Uses the answers remembered on this device. False when there are none for this person. */
export function openKeptAnswers(userId) {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (saved?.userId !== userId || saved.answers === undefined) return false;
    answers = saved.answers;
    return true;
  } catch {
    return false;
  }
}
export const answersFresh = () => fresh;

export const onboardingEnabled = cloudEnabled;
export const fitnessProfile = () => answers ?? null;
/** 'off' | 'unknown' (not loaded) | 'missing' (must answer) | 'ready' */
export const onboardingState = () => (!cloudEnabled ? 'off' : unavailable ? 'ready' : answers === undefined ? 'unknown' : answers === null ? 'missing' : 'ready');

const year = () => new Date().getFullYear();
// The form asks for age; the database stores the year of birth so it stays right over time.
const fromRow = ({ birth_year, user_id, created_at, updated_at, ...rest }) => ({ ...rest, age: year() - birth_year });
const toRow = ({ age, ...rest }, userId) => ({ ...rest, user_id: userId, birth_year: year() - age, target_weight_kg: rest.target_weight_kg ?? null });

export async function loadFitnessProfile(userId) {
  if (!cloudEnabled || !userId) {
    answers = undefined;
    return null;
  }
  const { data, error } = await cloud.from('fitness_profiles').select('*').eq('user_id', userId).maybeSingle();
  unavailable = !!error && answers === undefined;
  if (!error) {
    answers = data ? fromRow(data) : null;
    fresh = true;
    keep(userId);
  }
  return answers ?? null;
}

export function clearFitnessProfile() {
  answers = undefined;
  unavailable = false;
  fresh = false;
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* storage unavailable */
  }
}

export async function saveFitnessProfile(values, userId) {
  const { data, error } = await cloud.from('fitness_profiles').upsert(toRow(values, userId)).select().single();
  if (error) throw new Error(error.message);
  answers = fromRow(data);
  keep(userId);
  return answers;
}
