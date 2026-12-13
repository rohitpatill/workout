// #/plans: the user's saved workout plans. Switch the active one, customise, copy, delete.
import { user } from '../auth/auth.js';
import { cloudEnabled } from '../../shared/cloud.js';
import { ICON, esc } from '../../shared/ui.js';
import { activatePlan, deletePlan, savedPlans } from '../workout/plans.api.js';

const SOURCE = { original: 'Original', custom: 'Custom', generated: 'Generated' };
export const SWITCH_WARNING = 'Your workouts will follow this plan from today. Everything you have logged so far is kept.';

function card(p) {
  const locked = p.source !== 'custom';
  return `
    <div class="card plan ${p.is_active ? 'today' : ''}" data-id="${esc(p.id)}" data-name="${esc(p.name)}">
      <div class="row"><div><div class="eyebrow">${SOURCE[p.source]}${p.is_active ? ' · in use' : ''}</div><h2>${esc(p.name)}</h2></div></div>
      <div class="user-actions">
        ${p.is_active ? '' : '<button class="btn small" data-a="use">Use this plan</button>'}
        ${locked ? `<a class="btn ghost small" href="#/plans/copy/${esc(p.id)}">Customise a copy</a>` : `<a class="btn ghost small" href="#/plans/edit/${esc(p.id)}">Edit</a><a class="btn ghost small" href="#/plans/copy/${esc(p.id)}">Duplicate</a>`}
        ${!locked && !p.is_active ? '<button class="btn ghost small danger" data-a="delete">Delete</button>' : ''}
      </div>
      ${p.source === 'original' ? '<p class="small muted">Kept exactly as it was made. To change it, customise a copy.</p>' : ''}
    </div>`;
}

export function plansView(root) {
  let message = '';
  const paint = () => {
    const plans = savedPlans();
    root.innerHTML = `
      <header class="top with-back"><a class="back" href="#/plan" aria-label="Back to workout">${ICON.back}</a><div><div class="eyebrow">Workout</div><h1>Your plans</h1></div></header>
      ${
        !cloudEnabled
          ? '<div class="card"><p class="muted">Plans are saved to your account. Sign in to create and keep your own.</p></div>'
          : `${message ? `<p class="small warn" role="status">${esc(message)}</p>` : ''}
             ${plans.length ? plans.map(card).join('') : '<div class="card"><p class="muted">You have no plans yet.</p></div>'}
             <a class="btn wide" href="#/plans/new">Create a new plan</a>`
      }`;
  };
  root.onclick = async (e) => {
    const btn = e.target.closest('button[data-a]');
    const el = e.target.closest('.plan');
    if (!btn || !el) return;
    const { id, name } = el.dataset;
    const a = btn.dataset.a;
    if (a === 'use' && !confirm(`Switch to "${name}"?\n\n${SWITCH_WARNING}`)) return;
    if (a === 'delete' && !confirm(`Delete "${name}"? This cannot be undone.`)) return;
    btn.disabled = true;
    message = '';
    try {
      if (a === 'use') await activatePlan(user().id, id);
      else if (a === 'delete') await deletePlan(user().id, id);
    } catch (err) {
      message = `That did not work: ${err.message}`;
    }
    paint();
  };
  paint();
  return () => {
    root.onclick = null;
  };
}
