// The stats screen (#/stats): how often, how much and how strong, from the logged sets.
// All numbers come from analytics.js; this file only draws them.
import { EXERCISES } from '../exercise/exercises.js';
import { GROUPS } from '../exercise/exercise-meta.js';
import { days as planDays } from '../workout/plan.js';
import { allDays, dateKey } from '../../shared/store.js';
import { ICON, esc, fmtShort } from '../../shared/ui.js';
import { exerciseHistory, exercisesLogged, recentBests, setsByGroup, summary, weekly } from './analytics.js';

const WEEKS = 8;
const num = (n) => Math.round(n).toLocaleString();
const nameOf = (ex) => EXERCISES[ex]?.name ?? ex;
const daysAgo = (n) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return dateKey(d);
};
// A rounded top and a square foot, so a bar grows out of the baseline.
const barPath = (x, y, w, h, r = 4) => {
  const k = Math.min(r, h, w / 2);
  return `M${x},${y + h}V${y + k}Q${x},${y} ${x + k},${y}H${x + w - k}Q${x + w},${y} ${x + w},${y + k}V${y + h}Z`;
};
const niceMax = (v) => {
  if (v <= 5) return Math.max(1, Math.ceil(v));
  const step = 10 ** Math.floor(Math.log10(v));
  return Math.ceil(v / (step / 2)) * (step / 2);
};

/** Bars for the last weeks. Tapping a bar shows its numbers in the line under the chart. */
function weekBars(weeks, field, { target = 0, unit = '', chart }) {
  const W = 320;
  const H = 150;
  const left = 30;
  const base = H - 22;
  const top = 12;
  const max = niceMax(Math.max(target, ...weeks.map((w) => w[field])));
  const slot = (W - left - 4) / weeks.length;
  const bw = Math.min(24, slot - 6);
  const y = (v) => base - (v / max) * (base - top);
  return `
    <svg class="chart bars" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(chart)} for the last ${weeks.length} weeks">
      <line x1="${left}" x2="${W - 4}" y1="${base}" y2="${base}" class="axis" />
      <line x1="${left}" x2="${W - 4}" y1="${y(max)}" y2="${y(max)}" class="grid" />
      <text x="${left - 5}" y="${y(max) + 4}" text-anchor="end" class="lbl">${num(max)}</text>
      <text x="${left - 5}" y="${base + 4}" text-anchor="end" class="lbl">0</text>
      ${target ? `<line x1="${left}" x2="${W - 4}" y1="${y(target)}" y2="${y(target)}" class="target" /><text x="${W - 6}" y="${y(target) - 4}" text-anchor="end" class="lbl">plan ${target}</text>` : ''}
      ${weeks
        .map((w, i) => {
          const x = left + i * slot + (slot - bw) / 2;
          const h = Math.max(0, base - y(w[field]));
          const last = i === weeks.length - 1;
          return `<g class="mark" data-tip="${esc(`Week of ${fmtShort(w.week)}: ${num(w[field])}${unit}`)}" tabindex="0">
            <rect x="${left + i * slot}" y="${top}" width="${slot}" height="${base - top}" class="hit" />
            ${h > 0 ? `<path d="${barPath(x, base - h, bw, h)}" class="bar-mark ${last ? 'now' : ''}" />` : ''}
            ${i === 0 || last ? `<text x="${x + bw / 2}" y="${H - 6}" text-anchor="middle" class="lbl">${last ? 'this week' : fmtShort(w.week)}</text>` : ''}
          </g>`;
        })
        .join('')}
    </svg>
    <p class="small muted tip" aria-live="polite">Tap a bar for its number.</p>`;
}

/** Top-set weight (or best reps) of one exercise over time. */
function strengthChart(history, exName) {
  const { measure, points } = history;
  const unit = measure === 'kg' ? 'kg' : EXERCISES_UNIT(exName.id);
  if (points.length < 2) return '<p class="muted small">Log this exercise in two sessions to see a trend.</p>';
  const W = 320;
  const H = 160;
  const left = 30;
  const right = W - 10;
  const top = 12;
  const base = H - 22;
  const values = points.map((p) => p.value);
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const padV = Math.max(1, (hi - lo) * 0.15);
  const min = Math.max(0, lo - padV);
  const max = hi + padV;
  const x = (i) => left + (i / (points.length - 1)) * (right - left);
  const y = (v) => base - ((v - min) / (max - min)) * (base - top);
  const tip = (p) => (measure === 'kg' ? `${fmtShort(p.date)}: ${p.topW} kg × ${p.topR || '–'} (${p.sets} set${p.sets === 1 ? '' : 's'})` : `${fmtShort(p.date)}: best set ${p.value} ${unit} (${p.sets} set${p.sets === 1 ? '' : 's'})`);
  const best = points.reduce((b, p) => (p.value > b.value ? p : b), points[0]);
  return `
    <svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(exName.name)}: ${points[0].value} to ${points.at(-1).value} ${unit}">
      <line x1="${left}" x2="${right}" y1="${base}" y2="${base}" class="axis" />
      <line x1="${left}" x2="${right}" y1="${y(hi)}" y2="${y(hi)}" class="grid" />
      <text x="${left - 5}" y="${y(hi) + 4}" text-anchor="end" class="lbl">${hi}</text>
      ${lo !== hi ? `<text x="${left - 5}" y="${y(lo) + 4}" text-anchor="end" class="lbl">${lo}</text>` : ''}
      <polyline points="${points.map((p, i) => `${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ')}" class="line" />
      ${points
        .map((p, i) => `<g class="mark" data-tip="${esc(tip(p))}" tabindex="0"><circle cx="${x(i).toFixed(1)}" cy="${y(p.value).toFixed(1)}" r="14" class="hit" /><circle cx="${x(i).toFixed(1)}" cy="${y(p.value).toFixed(1)}" r="${p === best || i === points.length - 1 ? 4 : 2.5}" class="dot" /></g>`)
        .join('')}
      <text x="${left}" y="${H - 6}" class="lbl">${fmtShort(points[0].date)}</text>
      <text x="${right}" y="${H - 6}" text-anchor="end" class="lbl">${fmtShort(points.at(-1).date)}</text>
    </svg>
    <p class="small muted tip" aria-live="polite">Tap a point for that session.</p>`;
}
const EXERCISES_UNIT = (ex) => (EXERCISES[ex]?.unit === 'sec' ? 'sec' : EXERCISES[ex]?.unit === 'min' ? 'min' : 'reps');

function strengthCard(days, logged, chosen) {
  const history = exerciseHistory(days, chosen);
  const { measure, points } = history;
  const unit = measure === 'kg' ? 'kg' : EXERCISES_UNIT(chosen);
  const first = points[0];
  const last = points.at(-1);
  const best = points.length ? Math.max(...points.map((p) => p.value)) : null;
  const change = first && last ? +(last.value - first.value).toFixed(1) : null;
  return `
    <div class="card">
      <h3>Strength by exercise</h3>
      <label class="pick"><span class="small muted">Exercise</span>
        <select data-pick aria-label="Exercise">${logged.map(({ ex, sessions }) => `<option value="${esc(ex)}" ${ex === chosen ? 'selected' : ''}>${esc(nameOf(ex))} (${sessions})</option>`).join('')}</select>
      </label>
      ${
        points.length
          ? `<div class="stats three">
              <div><b>${last.value}</b><span>${unit} latest</span></div>
              <div><b>${best}</b><span>${unit} best</span></div>
              <div><b>${change > 0 ? '+' : ''}${change}</b><span>${unit} since first</span></div>
            </div>`
          : ''
      }
      <p class="small muted">${measure === 'kg' ? 'Heaviest completed set in each session.' : `Best set in each session, in ${unit}.`}</p>
      ${strengthChart(history, { id: chosen, name: nameOf(chosen) })}
      <details class="table"><summary>Show as a table</summary>
        <table><thead><tr><th>Date</th><th>${measure === 'kg' ? 'Top set' : 'Best set'}</th><th>Sets</th></tr></thead><tbody>
        ${points
          .slice()
          .reverse()
          .map((p) => `<tr><td>${fmtShort(p.date)}</td><td>${measure === 'kg' ? `${p.topW} kg × ${p.topR || '–'}` : `${p.value} ${unit}`}</td><td>${p.sets}</td></tr>`)
          .join('')}
        </tbody></table>
      </details>
      <a class="btn ghost wide" href="#/ex/${esc(chosen)}">Open this exercise</a>
    </div>`;
}

export function analyticsView(root, _params, query) {
  let chosen = query?.ex ?? null;

  const paint = () => {
    const days = allDays();
    const today = dateKey();
    const planned = planDays().length;
    const s = summary(days, today, planned);
    const back = `<a class="back" href="#/progress" aria-label="Back to progress">${ICON.back}</a>`;

    if (!s.workouts) {
      root.innerHTML = `
        <header class="top with-back">${back}<div><div class="eyebrow">From your logged sets</div><h1>Training stats</h1></div></header>
        <div class="card"><h3>Nothing to show yet</h3><p class="muted">Tick off your sets during a workout and your stats build up here: how often you train, how much work you do and how your strength changes.</p><a class="btn wide" href="#/">Go to today's workout</a></div>`;
      return;
    }

    const weeks = weekly(days, today, WEEKS);
    const groups = setsByGroup(days, daysAgo(27), today, GROUPS);
    const mostSets = Math.max(1, ...groups.map((g) => g.sets));
    const logged = exercisesLogged(days);
    if (!chosen || !logged.some((l) => l.ex === chosen)) chosen = (logged.find((l) => exerciseHistory(days, l.ex).measure === 'kg') ?? logged[0]).ex;
    const bests = recentBests(days, daysAgo(30)).slice(0, 8);

    root.innerHTML = `
      <header class="top with-back">${back}<div><div class="eyebrow">Since ${fmtShort(s.since)}</div><h1>Training stats</h1></div></header>
      <div class="stats">
        <div class="card"><b>${s.workouts}</b><span>workouts</span></div>
        <div class="card"><b>${s.perWeek ?? '–'}</b><span>a week, last 4</span></div>
        <div class="card"><b>${s.streak}</b><span>week${s.streak === 1 ? '' : 's'} on plan</span></div>
        <div class="card"><b>${num(s.sets)}</b><span>sets done</span></div>
      </div>
      <div class="card">
        <h3>Workouts per week</h3>
        <p class="small muted">${s.thisWeek} of ${planned || '–'} done this week.${s.streak > 1 ? ` ${s.streak} weeks in a row on plan.` : ''}</p>
        ${weekBars(weeks, 'sessions', { target: planned, unit: ' workouts', chart: 'Workouts per week' })}
      </div>
      <div class="card">
        <h3>Weight lifted per week</h3>
        <p class="small muted">Weight × reps of every completed set, in kg. Bodyweight and timed sets are not counted.</p>
        ${weeks.some((w) => w.volume) ? weekBars(weeks, 'volume', { unit: ' kg', chart: 'Weight lifted per week' }) : '<p class="muted small">No weighted sets logged in the last 8 weeks.</p>'}
      </div>
      <div class="card">
        <h3>Sets by muscle group</h3>
        <p class="small muted">Completed sets in the last 4 weeks.</p>
        ${
          groups.length
            ? groups
                .slice()
                .sort((a, b) => b.sets - a.sets)
                .map((g) => `<div class="hbar"><span>${esc(g.title)}</span><div class="bar"><i style="width:${(g.sets / mostSets) * 100}%"></i></div><b>${g.sets}</b></div>`)
                .join('')
            : '<p class="muted small">No sets in the last 4 weeks.</p>'
        }
      </div>
      ${strengthCard(days, logged, chosen)}
      <div class="card">
        <h3>Recent bests</h3>
        <p class="small muted">Exercises where you beat your previous best in the last 30 days.</p>
        ${
          bests.length
            ? bests
                .map((b) => `<a class="row hist" href="#/stats?ex=${esc(b.ex)}" data-ex="${esc(b.ex)}"><span>${esc(nameOf(b.ex))}<span class="small muted"> · ${fmtShort(b.date)}</span></span><span><b>${b.value} ${b.measure === 'kg' ? 'kg' : EXERCISES_UNIT(b.ex)}</b><span class="small muted"> from ${b.before}</span></span></a>`)
                .join('')
            : '<p class="muted small">None in the last 30 days. Add a little weight or one more rep when every set reaches the top of its range.</p>'
        }
      </div>`;
  };

  const showTip = (mark) => {
    const svg = mark.closest('svg');
    const line = svg?.nextElementSibling;
    if (!line?.classList.contains('tip')) return;
    svg.querySelectorAll('.mark.on').forEach((m) => m.classList.remove('on'));
    mark.classList.add('on');
    line.textContent = mark.dataset.tip;
    line.classList.remove('muted');
  };
  root.onclick = (e) => {
    const mark = e.target.closest('.mark');
    if (mark) return showTip(mark);
    const best = e.target.closest('[data-ex]');
    if (best) {
      e.preventDefault();
      chosen = best.dataset.ex;
      paint();
      root.querySelector('[data-pick]')?.closest('.card').scrollIntoView({ block: 'start' });
    }
  };
  root.onkeydown = (e) => {
    const mark = (e.key === 'Enter' || e.key === ' ') && e.target.closest?.('.mark');
    if (mark) {
      e.preventDefault();
      showTip(mark);
    }
  };
  root.onmouseover = (e) => {
    const mark = e.target.closest?.('.mark');
    if (mark) showTip(mark);
  };
  root.onchange = (e) => {
    if (!e.target.matches('[data-pick]')) return;
    chosen = e.target.value;
    const y = window.scrollY;
    paint();
    window.scrollTo(0, y);
  };
  paint();
  return () => {
    root.onclick = root.onkeydown = root.onmouseover = root.onchange = null;
  };
}
