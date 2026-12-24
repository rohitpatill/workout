// The Supabase client. Everything that talks to the backend imports `cloud` from here, so
// the backend can be swapped or mocked in one place. If the two VITE_SUPABASE_* values are
// not set (see .env.example) `cloud` is null and the app runs as a single local user.
import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

// PKCE returns from Google with ?code=... instead of a #fragment, which keeps the sign-in
// redirect out of the way of the app's own #/ routes.
export const cloud = url && key ? createClient(url, key, { auth: { flowType: 'pkce' } }) : null;
export const cloudEnabled = !!cloud;

/**
 * The sign-in kept on this device, read without the network; null when signed out. It is
 * only trusted for opening the app with what the device already holds: the server checks
 * every request itself.
 */
export function storedSession() {
  if (!cloud) return null;
  try {
    const saved = JSON.parse(localStorage.getItem(cloud.auth.storageKey) ?? 'null');
    return saved?.user?.id && saved.refresh_token ? saved : null;
  } catch {
    return null;
  }
}

/** Runs a database function and returns its result, turning a failure into an Error. */
export async function callFunction(name, args) {
  const { data, error } = await cloud.rpc(name, args);
  if (error) throw new Error(error.message);
  return data;
}
