// The signed-in user's saved plans (table plans). The active plan is also kept on the
// device so the app still opens at the gym with no signal.
import { cloud, cloudEnabled, callFunction } from '../../shared/cloud.js';
import { DEFAULT_PLAN } from './default-plan.js';
import { setCurrentPlan } from './plan.js';

// undefined = not loaded yet; otherwise the list of the user's plans (without their data,
// apart from the version number of the rules that built it)
let list;
let unavailable = false;
// True while the list is only the active plan remembered on this device. Anything that
// creates or changes plans must wait for the full list (see plansFresh).
let partial = false;

const cacheKey = (userId) => `forge.plan.${userId}`;
const readCache = (userId) => {
  try {
    return JSON.parse(localStorage.getItem(cacheKey(userId)) ?? 'null');
  } catch {
    return null;
  }
};
const writeCache = (userId, plan) => {
  try {
    if (plan) localStorage.setItem(cacheKey(userId), JSON.stringify(plan));
    else localStorage.removeItem(cacheKey(userId));
  } catch {
    /* storage unavailable */
  }
};

/** 'off' (no accounts: built-in plan) | 'unknown' (not loaded) | 'ready' */
export const plansState = () => (!cloudEnabled ? 'off' : list === undefined && !unavailable ? 'unknown' : 'ready');
/** True once the account's full list of plans has come from the server. */
export const plansFresh = () => list !== undefined && !partial;
export const savedPlans = () => list ?? [];
export const activePlanInfo = () => savedPlans().find((p) => p.is_active) ?? null;

/** True for the built-in plan (no accounts) and for a hand-made original plan. */
export const followingOriginalPlan = () => !cloudEnabled || activePlanInfo()?.source === 'original';

/** Without accounts the app always shows the built-in plan. */
export function useBuiltInPlan() {
  setCurrentPlan(DEFAULT_PLAN);
}

/** Shows the active plan remembered on this device. False when there is none. */
export function openKeptPlan(userId) {
  const kept = readCache(userId);
  if (!kept?.data) return false;
  const { data, ...info } = kept;
  list = [{ ...info, is_active: true, version: data.version ?? 1 }];
  partial = true;
  setCurrentPlan(data);
  return true;
}

export async function loadPlans(userId) {
  const { data, error } = await cloud.from('plans').select('id, name, source, is_active, data, updated_at').eq('user_id', userId).order('created_at');
  unavailable = !!error;
  if (error) {
    // Offline or the server is unreachable: fall back to the copy kept on this device.
    setCurrentPlan(readCache(userId)?.data ?? null);
    return;
  }
  const active = data.find((p) => p.is_active) ?? null;
  partial = false;
  list = data.map(({ data: plan, ...info }) => ({ ...info, version: plan?.version ?? 1 }));
  writeCache(userId, active);
  setCurrentPlan(active?.data ?? null);
}

export function clearPlans() {
  list = undefined;
  unavailable = false;
  partial = false;
  setCurrentPlan(null);
}

export async function createPlan(userId, { name, source, data, activate = false }) {
  const { data: row, error } = await cloud.from('plans').insert({ user_id: userId, name, source, data }).select('id').single();
  if (error) throw new Error(error.message);
  if (activate) await callFunction('activate_plan', { p_plan: row.id });
  await loadPlans(userId);
  return row.id;
}

export async function activatePlan(userId, planId) {
  await callFunction('activate_plan', { p_plan: planId });
  await loadPlans(userId);
}

/** One plan with its contents. */
export async function getPlan(planId) {
  const { data, error } = await cloud.from('plans').select('id, name, source, is_active, data').eq('id', planId).single();
  if (error) throw new Error(error.message);
  return data;
}

export async function updatePlan(userId, planId, { name, data }) {
  const { error } = await cloud.from('plans').update({ name, data }).eq('id', planId);
  if (error) throw new Error(error.message);
  await loadPlans(userId);
}

export async function deletePlan(userId, planId) {
  const { error } = await cloud.from('plans').delete().eq('id', planId);
  if (error) throw new Error(error.message);
  await loadPlans(userId);
}
