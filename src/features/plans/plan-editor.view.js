// Plan editor. Routes: #/plans/new, #/plans/edit/<id>, #/plans/copy/<id>.
// Works on a draft in memory; nothing is saved until Save is pressed.
import { user } from '../auth/auth.js';
import { cloudEnabled } from '../../shared/cloud.js';
import { ICON, esc } from '../../shared/ui.js';
import { exerciseInfo } from '../exercise/exercise-info.js';
import { GROUPS, clashes } from '../exercise/exercise-meta.js';
import { INJURY_AREAS, INJURY_STATUS } from '../onboarding/questions.js';
import { fitnessProfile } from '../onboarding/onboarding.api.js';
import { PER_LABEL } from '../workout/loads.js';
import { DEFAULT_PLAN } from '../workout/default-plan.js';
import { activatePlan, createPlan, getPlan, updatePlan } from '../workout/plans.api.js';
import { REST_CHOICES, WEEK, emptyPlan, finalise, focusOf, formatReps, loadOf, newItem, parseReps, problem, unitOf } from './plan-draft.js';
import { dropUnsaved, keepUnsaved, unsavedFor } from './unsaved.js';
import { SWITCH_WARNING } from './plans.view.js';

const UNIT_LABEL = { kg: 'reps', reps: 'reps', sec: 'seconds', min: 'minutes' };
const label = (list, value) => list.find((x) => x[0] === value)?.[1] ?? value;

function clashNote(exId, injuries) {
  const hit = clashes(exId, injuries);
  if (!hit.length) return '';
  const text = hit.map((i) => `${label(INJURY_AREAS, i.area).toLowerCase()} (${label(INJURY_STATUS, i.status).toLowerCase()})`).join(', ');
  return `<p class="small clash">Loads your ${esc(text)}</p>`;
}

export function planEditorView(root, [mode, id]) {
  const injuries = fitnessProfile()?.injuries ?? [];
  let name = '';
  let plan = emptyPlan();
  let wasActive = false;
  let dow = 1;
  let picking = false;
  let message = '';
  let busy = false;
  let loaded = mode === 'new';
  // Days whose focus line is still the automatic one, so it keeps following the exercises.
  const autoFocus = new Set();

  // Unsaved work is kept on the device. `original` is what the editor opened with; kept work
  // is only brought back if that has not changed since, for example on another device.
  const route = mode === 'new' ? 'new' : `${mode}/${id}`;
  let original = '';
  let restored = false;
  const contents = () => JSON.stringify({ name, plan });
  const keep = () => {
    if (!loaded || busy) return;
    if (contents() === original) dropUnsaved(user()?.id, route);
    else keepUnsaved(user()?.id, route, { name, plan, dow, auto: [...autoFocus], original });
  };
  const open = () => {
    original = contents();
    const kept = unsavedFor(user()?.id, route);
    if (kept && kept.original === original) {
      ({ name, plan, dow } = kept);
      kept.auto.forEach((d) => autoFocus.add(d));
      restored = true;
    } else if (kept) dropUnsaved(user()?.id, route);
  };
  const discard = () => {
    ({ name, plan } = JSON.parse(original));
    dow = plan.days[0]?.dow ?? 1;
    autoFocus.clear();
    restored = false;
    dropUnsaved(user()?.id, route);
  };

  const day = () => plan.days.find((d) => d.dow === dow);
  const ensureDay = () => {
    if (!day()) {
      plan.days.push({ id: `d${dow}`, dow, short: label(WEEK, dow), name: 'Workout', focus: '', items: [] });
      autoFocus.add(dow);
    }
    return day();
  };
  const refreshFocus = () => {
    const d = day();
    if (d && autoFocus.has(d.dow)) d.focus = focusOf(d.items);
  };

  // ---------- drawing ----------

  const itemCard = (item, i, count) => {
    const ex = exerciseInfo(item.ex);
    const reps = parseReps(item.reps);
    const load = loadOf(plan, item.ex);
    return `
      <div class="card item" data-i="${i}">
        <div class="row"><b class="grow">${esc(ex.name)}</b>
          <span class="item-move">
            <button data-a="up" aria-label="Move up" ${i === 0 ? 'disabled' : ''}>↑</button>
            <button data-a="down" aria-label="Move down" ${i === count - 1 ? 'disabled' : ''}>↓</button>
            <button data-a="remove" aria-label="Remove ${esc(ex.name)}">×</button>
          </span></div>
        ${clashNote(item.ex, injuries)}
        <div class="item-grid">
          <label><span>Sets</span><input type="number" inputmode="numeric" min="1" max="10" step="1" data-f="sets" value="${item.sets}" /></label>
          <label><span>${UNIT_LABEL[unitOf(item.ex)]} from</span><input type="number" inputmode="numeric" min="1" max="600" data-f="from" value="${reps.from ?? ''}" placeholder="${reps.from === null ? esc(reps.suffix) : ''}" /></label>
          <label><span>to</span><input type="number" inputmode="numeric" min="1" max="600" data-f="to" value="${reps.to ?? ''}" /></label>
          <label><span>Rest</span><select data-f="rest">${REST_CHOICES.map((r) => `<option value="${r}" ${r === item.rest ? 'selected' : ''}>${r ? `${r} s` : 'None'}</option>`).join('')}${REST_CHOICES.includes(item.rest) ? '' : `<option value="${item.rest}" selected>${item.rest} s</option>`}</select></label>
        </div>
        ${
          load?.kg
            ? `<div class="item-grid two">
                <label><span>Start weight from (${PER_LABEL[load.per]})</span><input type="number" inputmode="decimal" min="0" max="500" step="0.5" data-f="lo" value="${load.kg[0]}" /></label>
                <label><span>to</span><input type="number" inputmode="decimal" min="0" max="500" step="0.5" data-f="hi" value="${load.kg[1]}" /></label>
              </div>`
            : ''
        }
      </div>`;
  };

  const picker = () => `
    <div class="picker" role="dialog" aria-label="Add an exercise">
      <div class="picker-top"><h2>Add an exercise</h2><button class="back" data-a="close-picker" aria-label="Close">${ICON.close}</button></div>
      <div class="picker-search"><input type="search" data-search placeholder="Search by name or muscle" aria-label="Search exercises" autocomplete="off" enterkeyhint="search" /></div>
      <div class="picker-body">
        <p class="muted" data-none hidden>No exercise matches. Try a shorter word, such as “row” or “chest”.</p>
        ${GROUPS.map(
          ([, title, ids]) => `
          <h3>${title}</h3>
          <div class="card list">${ids
            .map((exId) => [exId, !!day()?.items.some((it) => it.ex === exId)])
            .map(([exId, added]) => `<button class="ex-row pick" data-add="${exId}" data-find="${esc(`${exerciseInfo(exId).name} ${exerciseInfo(exId).muscles} ${title}`.toLowerCase())}" ${added ? 'disabled' : ''}><span class="grow"><b>${esc(exerciseInfo(exId).name)}</b><span class="muted small">${esc(exerciseInfo(exId).muscles)}</span>${clashNote(exId, injuries)}</span><span class="add">${added ? '✓' : '+'}</span></button>`)
            .join('')}</div>`,
        ).join('')}
      </div>
    </div>`;

  const paint = () => {
    if (!loaded) {
      root.innerHTML = `<p class="muted loading">${message ? esc(message) : 'Loading…'}</p>`;
      return;
    }
    const d = day();
    root.innerHTML = `
      <header class="top with-back"><a class="back" href="#/plans" aria-label="Back to plans">${ICON.back}</a><div><div class="eyebrow">${mode === 'edit' ? 'Edit plan' : mode === 'copy' ? 'Customise a copy' : 'New plan'}</div><h1>Plan builder</h1></div></header>
      ${restored ? '<div class="card note"><div class="row"><p>Your unsaved changes were brought back.</p><button class="btn ghost small" data-a="discard">Discard them</button></div></div>' : ''}
      <label class="q"><span class="qlabel">Plan name</span><input type="text" maxlength="60" data-plan="name" value="${esc(name)}" placeholder="For example: Upper lower split" /></label>
      <div class="chips">${WEEK.map(([n, short]) => `<button class="chip ${n === dow ? 'on' : ''} ${plan.days.some((x) => x.dow === n && x.items.length) ? 'now' : ''}" data-dow="${n}">${short}</button>`).join('')}</div>
      ${
        d && d.items.length
          ? `<div class="item-grid two">
               <label><span>Day name</span><input type="text" maxlength="40" data-day="name" value="${esc(d.name)}" /></label>
               <label><span>Focus</span><input type="text" maxlength="60" data-day="focus" value="${esc(d.focus)}" /></label>
             </div>
             ${d.items.map((it, i) => itemCard(it, i, d.items.length)).join('')}`
          : `<div class="card"><h2>Rest day</h2><p class="muted">No exercises on ${label(WEEK, dow)}. Add one to make it a training day.</p></div>`
      }
      <button class="btn ghost wide" data-a="open-picker">+ Add exercise</button>
      <p class="small muted">A starting weight applies wherever that exercise appears in the plan. A dot under a day means it has exercises.</p>
      <p class="small warn" role="alert">${esc(message)}</p>
      <button class="btn wide" data-a="save" ${busy ? 'disabled' : ''}>${busy ? 'Saving…' : 'Save plan'}</button>
      ${picking ? picker() : ''}`;
    document.body.classList.toggle('noscroll', picking);
  };

  const repaintKeepingScroll = () => {
    const y = window.scrollY;
    paint();
    window.scrollTo(0, y);
  };

  // ---------- events ----------

  root.oninput = (e) => {
    const t = e.target;
    if (t.dataset.search !== undefined) {
      const words = t.value.toLowerCase().split(/\s+/).filter(Boolean);
      let any = false;
      root.querySelectorAll('.picker-body .list').forEach((list) => {
        const rows = [...list.children];
        for (const r of rows) r.hidden = !words.every((w) => r.dataset.find.includes(w));
        list.hidden = list.previousElementSibling.hidden = rows.every((r) => r.hidden);
        any ||= !list.hidden;
      });
      root.querySelector('[data-none]').hidden = any;
      root.querySelector('.picker-body').scrollTop = 0;
      return;
    }
    if (t.dataset.plan === 'name') name = t.value;
    else if (t.dataset.day) {
      day()[t.dataset.day] = t.value;
      if (t.dataset.day === 'focus') autoFocus.delete(dow);
    }
    keep();
  };

  root.onchange = (e) => {
    const t = e.target;
    const card = t.closest('.item');
    if (!card || !t.dataset.f) return;
    const item = day().items[Number(card.dataset.i)];
    const f = t.dataset.f;
    const num = t.value === '' ? null : Number(t.value);
    if (f === 'sets') item.sets = num ?? item.sets;
    else if (f === 'rest') item.rest = num ?? 0;
    else if (f === 'from' || f === 'to') {
      const reps = parseReps(item.reps);
      reps[f] = num;
      if (f === 'from' && (reps.to === null || reps.to < num)) reps.to = num;
      if (f === 'to' && num !== null && reps.from === null) reps.from = num;
      if (reps.to !== null && reps.from !== null && reps.to < reps.from) reps.to = reps.from;
      item.reps = formatReps(reps, item.ex);
      repaintKeepingScroll();
    } else if (f === 'lo' || f === 'hi') {
      const base = loadOf(plan, item.ex);
      const kg = [...base.kg];
      kg[f === 'lo' ? 0 : 1] = num ?? 0;
      if (kg[1] < kg[0]) kg[f === 'lo' ? 1 : 0] = kg[f === 'lo' ? 0 : 1];
      plan.loads[item.ex] = { ...base, kg };
      repaintKeepingScroll();
    }
    keep();
  };

  const save = async () => {
    message = problem(name, plan);
    if (!message && !cloudEnabled) message = 'Sign in to save plans to your account.';
    if (message) return paint();
    if (mode === 'edit' && wasActive && !confirm(`Save changes to the plan you are using?\n\n${SWITCH_WARNING}`)) return;
    busy = true;
    paint();
    try {
      const data = finalise(plan);
      if (mode === 'edit') await updatePlan(user().id, id, { name: name.trim(), data });
      else {
        const newId = await createPlan(user().id, { name: name.trim(), source: 'custom', data });
        if (confirm(`"${name.trim()}" is saved. Use it now?\n\n${SWITCH_WARNING}`)) await activatePlan(user().id, newId);
      }
      dropUnsaved(user()?.id, route);
      location.hash = '#/plans';
    } catch (err) {
      busy = false;
      message = `Could not save: ${err.message}`;
      paint();
    }
  };

  root.onclick = (e) => {
    const t = e.target.closest('button');
    if (!t) return;
    const d = t.dataset;
    message = '';
    if (d.dow !== undefined) dow = Number(d.dow);
    else if (d.add) {
      ensureDay().items.push(newItem(d.add));
      refreshFocus();
      picking = false;
    } else if (d.a === 'open-picker') picking = true;
    else if (d.a === 'close-picker') picking = false;
    else if (d.a === 'discard') {
      if (!confirm('Discard your unsaved changes to this plan?')) return;
      discard();
    } else if (d.a === 'save') return void save();
    else if (d.a === 'up' || d.a === 'down' || d.a === 'remove') {
      const items = day().items;
      const i = Number(t.closest('.item').dataset.i);
      if (d.a === 'remove') items.splice(i, 1);
      else {
        const j = d.a === 'up' ? i - 1 : i + 1;
        [items[i], items[j]] = [items[j], items[i]];
      }
      refreshFocus();
    } else return;
    keep();
    if (d.dow !== undefined || d.a === 'open-picker') paint();
    else repaintKeepingScroll();
  };

  // ---------- loading the plan to edit or copy ----------

  if (mode !== 'new') {
    const source = cloudEnabled ? getPlan(id) : Promise.resolve({ name: 'Built-in plan', data: DEFAULT_PLAN, is_active: false, source: 'original' });
    source
      .then((p) => {
        if (mode === 'edit' && p.source !== 'custom') throw new Error('This plan cannot be edited. Customise a copy instead.');
        plan = structuredClone(p.data);
        plan.loads ??= {};
        name = mode === 'copy' ? `${p.name} (copy)`.slice(0, 60) : p.name;
        wasActive = mode === 'edit' && p.is_active;
        dow = plan.days[0]?.dow ?? 1;
        loaded = true;
        open();
        paint();
      })
      .catch((err) => {
        message = `Could not open the plan: ${err.message}`;
        paint();
      });
  } else open();
  paint();

  return () => {
    document.body.classList.remove('noscroll');
    root.onclick = root.oninput = root.onchange = null;
  };
}
