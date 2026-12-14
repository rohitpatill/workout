// Accounts: Google sign-in, plus the signed-in user's profile row, which carries their
// access status and role. With no backend configured (see shared/cloud.js) the app runs as
// a single local user with no login.
//
// Every write goes through a database function that checks who is calling (see
// supabase/migrations); nothing here can grant access or admin rights by itself.
import { cloud, cloudEnabled, callFunction } from '../../shared/cloud.js';

export const authEnabled = cloudEnabled;

let session = null;
let profile = null;
const listeners = new Set();
const notify = () => listeners.forEach((fn) => fn());

export const user = () => session?.user ?? null;
export const currentProfile = () => profile;
export const isAdmin = () => profile?.role === 'admin';
/** Called whenever the signed-in user or their profile changes. */
export const onAuthChange = (fn) => listeners.add(fn);

// Where the signed-in user stands, in the order the app checks it.
export const GATE = { SIGNED_OUT: 'signed-out', NO_PROFILE: 'no-profile', NOTICE: 'notice', NEW: 'new', PENDING: 'pending', REJECTED: 'rejected', OPEN: 'open' };
export const NOTICE_VERSION = 1;

export function gate() {
  if (!authEnabled) return GATE.OPEN;
  if (!user()) return GATE.SIGNED_OUT;
  if (!profile) return GATE.NO_PROFILE;
  if ((profile.disclaimer_version ?? 0) < NOTICE_VERSION) return GATE.NOTICE;
  return { new: GATE.NEW, pending: GATE.PENDING, rejected: GATE.REJECTED, approved: GATE.OPEN }[profile.status] ?? GATE.NEW;
}

export async function refreshProfile() {
  const u = user();
  if (!u) {
    profile = null;
    return null;
  }
  const { data, error } = await cloud.from('profiles').select('*').eq('id', u.id).maybeSingle();
  if (!error) profile = data;
  return profile;
}

export async function initAuth() {
  if (!cloud) return;
  const { data } = await cloud.auth.getSession();
  session = data.session;
  await refreshProfile();
  cloud.auth.onAuthStateChange((_event, next) => {
    const changed = next?.user?.id !== session?.user?.id;
    session = next;
    if (!changed) return;
    // Supabase asks that no other Supabase call runs inside this callback, so defer it.
    setTimeout(async () => {
      await refreshProfile();
      notify();
    }, 0);
  });
}

// prompt=select_account makes Google always show its account chooser, so someone with
// several Google accounts can pick which one to use instead of being signed in silently.
export const signIn = () => cloud.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname, queryParams: { prompt: 'select_account' } } });
export const signOut = () => cloud.auth.signOut();

// Runs a database function that returns the caller's updated profile.
async function profileCall(fn, args) {
  profile = await callFunction(fn, args);
  notify();
  return profile;
}
export const acceptNotice = () => profileCall('accept_disclaimer', { p_version: NOTICE_VERSION });
export const requestAccess = () => profileCall('request_access');

// The name the person chose for themselves, or the one from their Google account.
export const displayName = () => profile?.display_name || profile?.full_name || '';
export const NAME_MAX = 30;
/**
 * Saves the person's own display name; an empty name goes back to the Google one. Access
 * does not change, so the screens are not told to start over as they are after sign-in.
 */
export async function setDisplayName(name) {
  profile = await callFunction('set_display_name', { p_name: name });
  return profile;
}
