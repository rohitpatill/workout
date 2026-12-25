import { days, warmup, notes, dayById, hasPlan, weeklyStretches } from './plan.js';
import { exerciseInfo } from '../exercise/exercise-info.js';
import { dateKey, doneCount, lastSets } from '../../shared/store.js';
import { trainedDates } from '../analytics/analytics.data.js';
import { loadLabel } from './coach.js';
import { itemsOn } from './swap.data.js';
import { activePlanInfo } from './plans.api.js';
import { ICON, esc } from '../../shared/ui.js';
import { WEEK } from '../plans/plan-draft.js';

export function planView(root) {
  const todayDow = new Date().getDay();
  if (!hasPlan()) {
    root.innerHTML = `
      <header class="top"><div class="eyebrow">Workout</div><h1>Workout plan</h1></header>
      <div class="card"><h2>No plan yet</h2><p class="muted">Your account does not have a workout plan yet. You can build one yourself.</p></div>
      <a class="btn wide" href="#/plans">Create a plan</a>`;
    return;
  }
  const restDays = WEEK.filter(([dow]) => !days().some((x) => x.dow === dow)).map(([, short]) => short);
  root.innerHTML = `
    <header class="top"><div class="eyebrow">${days().length} training days, ${restDays.length} rest</div><h1>Workout plan</h1></header>
    ${days().map(
      (d) => `
      <a class="card link ${d.dow === todayDow ? 'today' : ''}" href="#/day/${d.id}">
        <div class="row"><div><div class="eyebrow">${d.short}${d.dow === todayDow ? ' · today' : ''}</div><h2>${esc(d.name)}</h2><p class="muted">${esc(d.focus)} · ${d.items.length} exercises</p></div>${ICON.chev}</div>
      </a>`,
    ).join('')}
    ${restDays.length ? `<div class="card"><div class="eyebrow">${restDays.join(', ')}</div><h2>Rest</h2><p class="muted">30–40 minute walk.</p></div>` : ''}
    <a class="btn ghost wide" href="#/plans">Manage plans</a>
    ${notes().length ? `<div class="card note"><b>Rules</b><ul>${notes().map((r) => `<li>${esc(r)}</li>`).join('')}</ul></div>` : ''}`;
}

// A session in the order it is done. Items without a part are the workout itself, which
// is all a hand-made plan has.
const SECTIONS = [
  ['main', 'Workout'],
  ['cardio', 'Cardio'],
  ['cool', 'Cool-down · 5 minutes'],
];

const exRow = (item, dayId, date, n, warm = false) => {
  const ex = exerciseInfo(item.ex);
  const done = Math.min(item.sets, doneCount(date, item.ex, { warm }));
  const load = loadLabel(item.ex, lastSets(item.ex, date, { warm }), item.reps);
  return `
    <a class="ex-row" href="#/ex/${item.ex}?d=${warm ? `warmup&day=${dayId}` : dayId}">
      <span class="num ${done >= item.sets ? 'done' : ''}">${done >= item.sets ? ICON.check : n}</span>
      <span class="grow"><b>${esc(ex.name)}</b><span class="muted small">${item.sets} × ${esc(item.reps)}${load ? ` · ${esc(load)}` : ''}${done && done < item.sets ? ` · ${done} done` : ''}${item.from ? ' · swapped today' : ''}</span></span>
      ${ICON.chev}
    </a>`;
};

export function dayView(root, [id]) {
  const day = dayById(id);
  if (!day) {
    location.hash = '#/plan';
    return;
  }
  const date = dateKey();
  const todays = itemsOn(day, date);
  root.innerHTML = `
    <header class="top with-back"><a class="back" href="#/plan" aria-label="Back to plan">${ICON.back}</a><div><div class="eyebrow">${day.short} · ${day.items.length} exercises</div><h1>${esc(day.name)}</h1></div></header>
    <p class="muted lead">${esc(day.focus)}. Tap an exercise to see how to do it and log your sets.</p>
    <h3>Warm-up · ${warmup().some((w) => w.part === 'cardio') ? '5–10 minutes' : '5 minutes'}</h3>
    <div class="card list">${warmup().map((w, i) => exRow(w, day.id, date, i + 1, true)).join('')}</div>
    ${SECTIONS.map(([part, title]) => {
      const items = todays.filter((it) => (it.part ?? 'main') === part);
      return items.length ? `<h3>${title}</h3><div class="card list">${items.map((it, i) => exRow(it, day.id, date, i + 1)).join('')}</div>` : '';
    }).join('')}
    ${todays.some((it) => it.part === 'cool') && activePlanInfo()?.source === 'generated' && !weeklyStretches() ? '<p class="small muted">Same stretches every time? <a class="accent" href="#/settings">Turn on new stretches every week</a> in Settings.</p>' : ''}
    ${trainedDates().includes(date) ? '<a class="btn wide" href="#/recap">See today’s recap</a>' : ''}`;
}
