// Admin actions. The database re-checks that the caller is an admin on every one of these.
import { cloud, callFunction } from '../../shared/cloud.js';

export async function listUsers() {
  const { data, error } = await cloud.from('profiles').select('*').order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return data;
}
export const setUserStatus = (id, status) => callFunction('admin_set_status', { p_user: id, p_status: status });
export const setUserRole = (id, role) => callFunction('admin_set_role', { p_user: id, p_role: role });
export const removeUser = (id) => callFunction('admin_remove_user', { p_user: id });
