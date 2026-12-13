// Admin screen: approve or refuse access requests, remove users, and manage who is an
// admin. Only reachable by admins, and the database re-checks every action.
import { isAdmin, user } from '../auth/auth.js';
import { listUsers, removeUser, setUserRole, setUserStatus } from './admin.api.js';
import { ICON, esc, fmtShort } from '../../shared/ui.js';

const GROUPS = [
  ['pending', 'Waiting for approval'],
  ['approved', 'Approved'],
  ['rejected', 'Not approved'],
  ['new', 'Signed in, not requested yet'],
];

const day = (iso) => (iso ? fmtShort(iso.slice(0, 10)) : '');

function row(p, me) {
  const self = p.id === me;
  const admin = p.role === 'admin';
  const actions = [];
  if (!self && !admin) {
    if (p.status !== 'approved') actions.push(`<button class="btn small" data-a="approve">Approve</button>`);
    if (p.status !== 'rejected') actions.push(`<button class="btn ghost small" data-a="reject">${p.status === 'approved' ? 'Revoke' : 'Reject'}</button>`);
    if (p.status === 'approved') actions.push(`<button class="btn ghost small" data-a="promote">Make admin</button>`);
    actions.push(`<button class="btn ghost small danger" data-a="remove">Remove</button>`);
  } else if (!self && admin) {
    actions.push(`<button class="btn ghost small" data-a="demote">Remove admin</button>`);
  }
  return `
    <div class="user" data-id="${esc(p.id)}" data-name="${esc(p.full_name || p.email)}">
      <div class="row">
        ${p.avatar_url ? `<img src="${esc(p.avatar_url)}" alt="" width="40" height="40" referrerpolicy="no-referrer" />` : '<span class="avatar"></span>'}
        <span class="grow"><b>${esc(p.full_name || 'No name')}${admin ? ' <span class="tag">Admin</span>' : ''}${self ? ' <span class="tag">You</span>' : ''}</b>
          <span class="small muted">${esc(p.email)}</span>
          <span class="small muted">${p.requested_at ? `Requested ${day(p.requested_at)}` : `Joined ${day(p.created_at)}`}</span></span>
      </div>
      ${actions.length ? `<div class="user-actions">${actions.join('')}</div>` : ''}
    </div>`;
}

export function adminView(root) {
  if (!isAdmin()) {
    location.hash = '#/';
    return;
  }
  let users = [];
  let message = '';
  const paint = (loading = false) => {
    const me = user()?.id;
    root.innerHTML = `
      <header class="top with-back"><a class="back" href="#/progress" aria-label="Back">${ICON.back}</a><div><div class="eyebrow">Admin</div><h1>People</h1></div></header>
      ${message ? `<p class="small" role="status">${esc(message)}</p>` : ''}
      ${loading ? '<p class="muted">Loading…</p>' : ''}
      ${GROUPS.map(([status, title]) => {
        const list = users.filter((u) => u.status === status);
        if (!list.length) return status === 'pending' && !loading ? `<h3>${title}</h3><div class="card"><p class="muted">No requests waiting.</p></div>` : '';
        return `<h3>${title} · ${list.length}</h3><div class="card users">${list.map((u) => row(u, me)).join('')}</div>`;
      }).join('')}`;
  };
  const reload = async () => {
    try {
      users = await listUsers();
    } catch (err) {
      message = `Could not load the list: ${err.message}`;
    }
    paint();
  };
  root.onclick = async (e) => {
    const btn = e.target.closest('[data-a]');
    const el = e.target.closest('.user');
    if (!btn || !el) return;
    const { id, name } = el.dataset;
    const a = btn.dataset.a;
    const confirms = {
      remove: `Remove ${name}? This deletes their account and all their data. It cannot be undone.`,
      promote: `Make ${name} an admin? They will be able to approve, remove and promote people.`,
      demote: `Remove admin rights from ${name}?`,
    };
    if (confirms[a] && !confirm(confirms[a])) return;
    btn.disabled = true;
    message = '';
    try {
      if (a === 'approve') await setUserStatus(id, 'approved');
      else if (a === 'reject') await setUserStatus(id, 'rejected');
      else if (a === 'promote') await setUserRole(id, 'admin');
      else if (a === 'demote') await setUserRole(id, 'user');
      else if (a === 'remove') await removeUser(id);
    } catch (err) {
      message = `That did not work: ${err.message}`;
    }
    await reload();
  };
  paint(true);
  reload();
  return () => {
    root.onclick = null;
  };
}
