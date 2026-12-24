// The stats screen (#/stats): this week in short, the weekly report, the muscle map, the
// calendar, then how often, how much and how strong over time. All numbers come from
// analytics.js and insights.js; this file only draws them.
import { ICON, bar, esc, fmtShort } from '../../shared/ui.js';
import { exerciseHistory, exercisesLogged, recentBests, summary, weekGoal, weekOf, weekly } from './analytics.js';
import { bestLabel, hlOf, nameOf, statsContext, unitOf } from './analytics.data.js';
import { bodyMapHtml, mountBodyMap } from './bodymap.js';
import { addDays, dayDetail, insights, monthGrid, muscleLoad, weekReport } from './insights.js';

const WEEKS = 8;
const num = (n) => Math.round(n).toLocaleString();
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
const EXERCISES_UNIT = unitOf;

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


const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const signed = (n) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n)}`;
const litres = (glasses, ml) => +((glasses * ml) / 1000).toFixed(2);
const dayName = (key) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
};
const monthTitle = (month) => {
  const [y, m] = month.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
};
const shiftMonth = (month, n) => {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

// Each line carries a sign and a spoken label as well as a colour.
const TONE = { good: ['✓', 'Going well'], warn: ['!', 'Worth a look'], info: ['i', 'For your information'] };
function insightsCard(ctx) {
  const items = insights(ctx);
  if (!items.length) return '';
  return `
    <div class="card">
      <h3>In short</h3>
      <ul class="insights">${items.map((i) => `<li class="t-${i.tone}"><span class="sign" role="img" aria-label="${TONE[i.tone][1]}">${TONE[i.tone][0]}</span><span>${esc(i.text)}</span></li>`).join('')}</ul>
    </div>`;
}

function weekCard(ctx, week, firstWeek) {
  const { days, today } = ctx;
  const thisWeek = weekOf(today);
  const r = weekReport(days, ctx.body, week, ctx);
  const running = week === thisWeek;
  const title = running ? 'This week' : week === addDays(thisWeek, -7) ? 'Last week' : `Week of ${fmtShort(week)}`;
  // A running week is judged on the days that have happened so far.
  const span = running ? WEEKDAYS.findIndex((_, i) => addDays(week, i) === today) + 1 : 7;
  const change = r.volumeChange === null ? (r.volume ? 'Nothing to compare with yet' : 'No weighted sets') : r.volumeChange === 0 ? 'Same as the week before' : `${signed(r.volumeChange)}% on the week before`;
  const tile = (value, label, sub = '', extra = '') => `<div class="tile"><b>${value}</b><span>${label}</span>${sub ? `<small>${sub}</small>` : ''}${extra}</div>`;
  return `
    <div class="card">
      <div class="row"><div><h3>${title}</h3><p class="small muted">${fmtShort(week)} to ${fmtShort(addDays(week, 6))}</p></div>
        <div class="stepper"><button data-a="wk-prev" aria-label="Earlier week" ${week <= firstWeek ? 'disabled' : ''}>‹</button><button data-a="wk-next" aria-label="Later week" ${running ? 'disabled' : ''}>›</button></div></div>
      <div class="weekdots" role="img" aria-label="${r.sessions} workout${r.sessions === 1 ? '' : 's'} this week">
        ${WEEKDAYS.map((name, i) => {
          const date = addDays(week, i);
          const on = dayDetail(days, [], date, []).sets > 0;
          return `<span class="${on ? 'on' : ''} ${date === today ? 'now' : ''} ${date > today ? 'later' : ''}"><i>${on ? ICON.check : ''}</i>${name[0]}</span>`;
        }).join('')}
      </div>
      <div class="tiles">
        ${tile(`${r.sessions}${r.planned ? `<em> of ${r.planned}</em>` : ''}`, 'workouts', '', r.planned ? bar(r.sessions, r.planned) : '')}
        ${tile(r.volume ? `${num(r.volume)}<em> kg</em>` : '–', 'weight lifted', change)}
        ${tile(`${r.proteinDays}<em> of ${span} day${span === 1 ? '' : 's'}</em>`, 'protein target', r.dietDays ? `Meals ticked on ${r.dietDays} day${r.dietDays === 1 ? '' : 's'}` : 'No meals ticked')}
        ${tile(`${r.waterDays}<em> of ${span} day${span === 1 ? '' : 's'}</em>`, 'water target')}
        ${tile(r.weight === null ? '–' : `${r.weight}<em> kg</em>`, 'average weight', r.weight === null ? 'No weigh-in' : r.weightChange === null ? 'No weigh-in the week before' : r.weightChange === 0 ? 'Same as the week before' : `${signed(r.weightChange)} kg on the week before`)}
        ${tile(r.bests, `new best${r.bests === 1 ? '' : 's'}`, `${r.sets} sets done`)}
      </div>
    </div>`;
}

function calendarCard(ctx, month, picked, firstMonth) {
  const { days, today, targets } = ctx;
  const weeks = monthGrid(days, month, { meals: ctx.meals, waterTarget: targets.waterGlasses });
  const cells = weeks.flat();
  const trained = cells.filter((c) => c.inMonth && c.sets).length;
  const cell = (c) => {
    if (!c.inMonth) return '<span class="cal-day out"></span>';
    const label = `${dayName(c.date)}: ${c.sets ? `${c.sets} sets` : 'no workout'}${c.meals ? ', all meals eaten' : ''}${c.water ? ', water target reached' : ''}`;
    return `<button class="cal-day lv${c.level} ${c.date === today ? 'now' : ''} ${c.date === picked ? 'on' : ''}" data-day="${c.date}" aria-label="${esc(label)}" aria-pressed="${c.date === picked}" ${c.date > today ? 'disabled' : ''}><span>${Number(c.date.slice(8))}</span><em>${c.meals ? '<i class="m"></i>' : ''}${c.water ? '<i class="w"></i>' : ''}</em></button>`;
  };
  let detail = '<p class="small muted">Tap a day to see what you did.</p>';
  if (picked && picked.slice(0, 7) === month) {
    const d = dayDetail(days, ctx.body, picked, ctx.meals);
    // The list shows stretches too, although the totals do not count them.
    const done = dayDetail(ctx.everything, [], picked, []).exercises;
    const set = (s) => (s.w ? `${s.w}×${s.r || '–'}` : `${s.r || '–'}`);
    const lines = [];
    if (d.diet.eaten) lines.push(`<div class="row small"><span>Meals</span><span>${d.diet.eaten} of ${d.diet.total} · ${num(d.diet.kcal)} kcal · ${d.diet.protein} g protein</span></div>`);
    if (d.diet.water) lines.push(`<div class="row small"><span>Water</span><span>${litres(d.diet.water, targets.glassMl ?? 250)} L</span></div>`);
    if (d.weight !== null) lines.push(`<div class="row small"><span>Weight</span><span>${d.weight} kg</span></div>`);
    detail = `
      <div class="cal-detail">
        <div class="row"><b>${esc(dayName(picked))}</b>${d.sets ? `<a class="small accent" href="#/recap/${picked}">Open recap</a>` : ''}</div>
        ${d.sets ? `<div class="row small"><span>Workout</span><span>${d.sets} sets${d.volume ? ` · ${num(d.volume)} kg` : ''}</span></div>` : ''}
        ${done.map((e) => `<div class="row small muted"><span>${esc(nameOf(e.ex))}</span><span>${e.sets.map(set).join(', ')}</span></div>`).join('')}
        ${lines.join('')}
        ${!done.length && !lines.length ? '<p class="small muted">Nothing logged on this day.</p>' : ''}
      </div>`;
  }
  return `
    <div class="card">
      <div class="row"><div><h3>${esc(monthTitle(month))}</h3><p class="small muted">${trained} workout${trained === 1 ? '' : 's'} this month</p></div>
        <div class="stepper"><button data-a="cal-prev" aria-label="Earlier month" ${month <= firstMonth ? 'disabled' : ''}>‹</button><button data-a="cal-next" aria-label="Later month" ${month >= today.slice(0, 7) ? 'disabled' : ''}>›</button></div></div>
      <div class="cal">
        ${WEEKDAYS.map((d) => `<span class="cal-head">${d[0]}</span>`).join('')}
        ${cells.map(cell).join('')}
      </div>
      <p class="small muted cal-key"><span class="cal-day lv1"></span><span class="cal-day lv2"></span><span class="cal-day lv3"></span> more sets<i class="m"></i> all meals eaten<i class="w"></i> water target reached</p>
      ${detail}
    </div>`;
}

export function analyticsView(root, _params, query) {
  const ctx = statsContext();
  const { days, today } = ctx;
  const s = summary(days, today, ctx.planned);
  const back = `<a class="back" href="#/progress" aria-label="Back to progress">${ICON.back}</a>`;
  if (!s.workouts) {
    root.innerHTML = `
      <header class="top with-back">${back}<div><div class="eyebrow">From your logged sets</div><h1>Training stats</h1></div></header>
      <div class="card"><h3>Nothing to show yet</h3><p class="muted">Tick off your sets during a workout and your stats build up here: your week, the muscles you worked, a calendar of every day and how your strength changes.</p><a class="btn wide" href="#/">Go to today's workout</a></div>`;
    return;
  }

  const thisWeek = weekOf(today);
  const firstWeek = weekOf(s.since);
  const firstMonth = Object.keys(days).sort()[0]?.slice(0, 7) ?? today.slice(0, 7);
  let chosen = query?.ex ?? null;
  let week = thisWeek;
  let period = 'week';
  let month = today.slice(0, 7);
  let picked = today;

  root.innerHTML = `
    <header class="top with-back">${back}<div><div class="eyebrow">Since ${fmtShort(s.since)}</div><h1>Training stats</h1></div></header>
    <div class="stats">
      <div class="card"><b>${s.workouts}</b><span>workouts</span></div>
      <div class="card"><b>${s.perWeek ?? '–'}</b><span>a week, last 4</span></div>
      <div class="card"><b>${s.streak}</b><span>week${s.streak === 1 ? '' : 's'} on plan</span></div>
      <div class="card"><b>${num(s.sets)}</b><span>sets done</span></div>
    </div>
    ${insightsCard(ctx)}
    <div data-sec="week"></div>
    <div class="card" data-sec="muscles">
      <h3>Muscles worked</h3>
      <div class="chips"><button class="chip on" data-period="week">This week</button><button class="chip" data-period="month">Last 4 weeks</button></div>
      ${bodyMapHtml()}
    </div>
    <div data-sec="calendar"></div>
    <div data-sec="charts"></div>`;
  const sec = (name) => root.querySelector(`[data-sec="${name}"]`);

  const paintWeek = () => (sec('week').innerHTML = weekCard(ctx, week, firstWeek));
  const paintCalendar = () => (sec('calendar').innerHTML = calendarCard(ctx, month, picked, firstMonth));
  const load = () => muscleLoad(days, period === 'week' ? thisWeek : addDays(today, -27), today, hlOf).load;
  const emptyMap = () => (period === 'week' ? 'No sets logged yet this week.' : 'No sets logged in the last 4 weeks.');
  const map = mountBodyMap(sec('muscles'), load(), emptyMap());
  const paintCharts = () => {
    const weeks = weekly(days, today, WEEKS);
    const logged = exercisesLogged(days);
    if (!chosen || !logged.some((l) => l.ex === chosen)) chosen = (logged.find((l) => exerciseHistory(days, l.ex).measure === 'kg') ?? logged[0]).ex;
    const bests = recentBests(days, addDays(today, -30)).slice(0, 8);
    sec('charts').innerHTML = `
      <div class="card">
        <h3>Workouts per week</h3>
        <p class="small muted">${s.thisWeek} of ${ctx.planned || '–'} done this week.${s.streak > 1 ? ` ${s.streak} weeks in a row on plan.` : ''}${ctx.planned >= 4 ? ` A week with ${weekGoal(ctx.planned)} or more counts as on plan.` : ''}</p>
        ${weekBars(weeks, 'sessions', { target: ctx.planned, unit: ' workouts', chart: 'Workouts per week' })}
      </div>
      <div class="card">
        <h3>Weight lifted per week</h3>
        <p class="small muted">Weight × reps of every completed set, in kg. Bodyweight and timed sets are not counted.</p>
        ${weeks.some((w) => w.volume) ? weekBars(weeks, 'volume', { unit: ' kg', chart: 'Weight lifted per week' }) : '<p class="muted small">No weighted sets logged in the last 8 weeks.</p>'}
      </div>
      ${strengthCard(days, logged, chosen)}
      <div class="card">
        <h3>Recent bests</h3>
        <p class="small muted">Exercises where you beat your previous best in the last 30 days.</p>
        ${
          bests.length
            ? bests
                .map((b) => `<a class="row hist" href="#/stats?ex=${esc(b.ex)}" data-ex="${esc(b.ex)}"><span>${esc(nameOf(b.ex))}<span class="small muted"> · ${fmtShort(b.date)}</span></span><span><b>${bestLabel(b)[0]}</b><span class="small muted"> from ${bestLabel(b)[1]}</span></span></a>`)
                .join('')
            : '<p class="muted small">None in the last 30 days. Add a little weight or one more rep when every set reaches the top of its range.</p>'
        }
      </div>`;
  };
  const toStrength = () => root.querySelector('[data-pick]')?.closest('.card').scrollIntoView({ block: 'start' });
  paintWeek();
  paintCalendar();
  paintCharts();
  if (query?.ex) toStrength();

  const showTip = (mark) => {
    const svg = mark.closest('svg');
    const line = svg?.nextElementSibling;
    if (!line?.classList.contains('tip')) return;
    svg.querySelectorAll('.mark.on').forEach((m) => m.classList.remove('on'));
    mark.classList.add('on');
    line.textContent = mark.dataset.tip;
    line.classList.remove('muted');
  };
  // Repaints one part of the screen and keeps the page where it was.
  const keep = (paint) => {
    const y = window.scrollY;
    paint();
    window.scrollTo(0, y);
  };
  const ACTIONS = {
    'wk-prev': () => keep(() => ((week = addDays(week, -7)), paintWeek())),
    'wk-next': () => keep(() => ((week = addDays(week, 7)), paintWeek())),
    'cal-prev': () => keep(() => ((month = shiftMonth(month, -1)), paintCalendar())),
    'cal-next': () => keep(() => ((month = shiftMonth(month, 1)), paintCalendar())),
    'map-front': () => map.view('front'),
    'map-back': () => map.view('back'),
  };
  root.onclick = (e) => {
    const mark = e.target.closest('.mark');
    if (mark) return showTip(mark);
    const best = e.target.closest('[data-ex]');
    if (best) {
      e.preventDefault();
      chosen = best.dataset.ex;
      paintCharts();
      return toStrength();
    }
    const day = e.target.closest('[data-day]');
    if (day) {
      picked = day.dataset.day;
      return keep(paintCalendar);
    }
    const chip = e.target.closest('[data-period]');
    if (chip) {
      period = chip.dataset.period;
      sec('muscles').querySelectorAll('[data-period]').forEach((c) => c.classList.toggle('on', c === chip));
      return map.update(load(), emptyMap());
    }
    ACTIONS[e.target.closest('[data-a]')?.dataset.a]?.();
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
    keep(paintCharts);
  };
  return () => {
    root.onclick = root.onkeydown = root.onmouseover = root.onchange = null;
    map.dispose();
  };
}
