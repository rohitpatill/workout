// Accounts: Google sign-in through Supabase, plus the signed-in user's profile row, which
// carries their access status and role. If the two VITE_SUPABASE_* values are not set (see
// .env.example) the app runs as a single local user with no login.
//
// Every write goes through a database function that checks who is calling (see
// supabase/migrations); nothing here can grant access or admin rights by itself.
import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

// PKCE returns from Google with ?code=... instead of a #fragment, which keeps the sign-in
// redirect out of the way of the app's own #/ routes.
export const cloud = url && key ? createClient(url, key, { auth: { flowType: 'pkce' } }) : null;
export const authEnabled = !!cloud;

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

export const signIn = () => cloud.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname } });
export const signOut = () => cloud.auth.signOut();

// Runs a database function that returns the caller's updated profile.
async function profileCall(fn, args) {
  const { data, error } = await cloud.rpc(fn, args);
  if (error) throw new Error(error.message);
  profile = data;
  notify();
  return profile;
}
export const acceptNotice = () => profileCall('accept_disclaimer', { p_version: NOTICE_VERSION });
export const requestAccess = () => profileCall('request_access');

// ---------- admin ----------

async function adminCall(fn, args) {
  const { data, error } = await cloud.rpc(fn, args);
  if (error) throw new Error(error.message);
  return data;
}
export async function listUsers() {
  const { data, error } = await cloud.from('profiles').select('*').order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return data;
}
export const setUserStatus = (id, status) => adminCall('admin_set_status', { p_user: id, p_status: status });
export const setUserRole = (id, role) => adminCall('admin_set_role', { p_user: id, p_role: role });
export const removeUser = (id) => adminCall('admin_remove_user', { p_user: id });
