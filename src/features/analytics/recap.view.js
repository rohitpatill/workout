// The workout recap (#/recap or #/recap/YYYY-MM-DD): one session looked back on. Shown
// after the last exercise of a workout and from any trained day in the calendar.
import { dateKey } from '../../shared/store.js';
import { ICON, esc, fmtShort } from '../../shared/ui.js';
import { bestLabel, hlOf, nameOf, trainingDays, unitOf } from './analytics.data.js';
import { bodyMapHtml, mountBodyMap } from './bodymap.js';
import { muscleLoad, sessionRecap } from './insights.js';
import { shareRecap } from '../share/share.view.js';
import { currentProfile } from '../auth/auth.js';

// The name on a shared card: the one the person chose, in full, or else the first word of
// their Google name.
const cardName = () => currentProfile()?.display_name || (currentProfile()?.full_name ?? '').trim().split(/\s+/)[0] || '';
import { toast } from '../../shared/toast.js';

const num = (n) => Math.round(n).toLocaleString();
const signed = (n, unit) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n)} ${unit}`;

// Something to picture the total by. The largest thing the total reaches at least once.
const THINGS = [
  [5000, 'an elephant', 'elephants'],
  [1000, 'a small car', 'small cars'],
  [450, 'a grand piano', 'grand pianos'],
  [75, 'an adult', 'adults'],
];
function pictured(volume) {
  const thing = THINGS.find(([kg]) => volume >= kg);
  if (!thing) return '';
  const n = Math.round((volume / thing[0]) * 10) / 10;
  return `About the weight of ${n === 1 ? thing[1] : `${n} ${thing[2]}`}.`;
}

const longDate = (key) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
};

function exerciseRow(e) {
  const unit = e.measure === 'kg' ? 'kg' : unitOf(e.ex);
  const top = e.measure === 'kg' ? `${e.topW} kg × ${e.topR || '–'}` : `${e.value} ${unit}`;
  // Direction is said in words and with a sign, never by colour alone. With the same top
  // weight as last time, more or fewer reps on it is the change worth showing.
  const reps = e.measure === 'kg' && e.change === 0 && e.prev.topR && e.topR ? e.topR - e.prev.topR : 0;
  const pill = (text, cls = '') => `<span class="delta ${cls}">${text}</span>`;
  const change = e.best
    ? pill('New best', 'best')
    : e.change === null
      ? pill('First time')
      : reps
        ? pill(`${signed(reps, reps === 1 || reps === -1 ? 'rep' : 'reps')}`, reps > 0 ? 'up' : '')
        : e.change === 0
          ? pill('Same as last time')
          : pill(signed(e.change, unit), e.change > 0 ? 'up' : '');
  return `
    <a class="ex-row" href="#/stats?ex=${esc(e.ex)}">
      <span class="grow"><b>${esc(nameOf(e.ex))}</b><span class="muted small">${e.sets} set${e.sets === 1 ? '' : 's'} · top ${top}${e.prev ? ` · last ${e.prev.value} ${unit} on ${fmtShort(e.prev.date)}` : ''}</span></span>
      ${change}
    </a>`;
}

export function recapView(root, [date = dateKey()]) {
  const today = dateKey();
  const days = trainingDays();
  const r = sessionRecap(days, date);
  const back = `<a class="back" href="${date === today ? '#/' : '#/stats'}" aria-label="Back">${ICON.back}</a>`;
  if (!r) {
    root.innerHTML = `
      <header class="top with-back">${back}<div><div class="eyebrow">${esc(longDate(date))}</div><h1>Workout recap</h1></div></header>
      <div class="card"><h3>No sets ticked on this day</h3><p class="muted">Tick off your sets during a workout and the recap appears here.</p><a class="btn wide" href="#/">Go to today</a></div>`;
    return;
  }
  const bests = r.exercises.filter((e) => e.best);
  const volumeChange = r.last && r.volume && r.last.volume ? r.volume - r.last.volume : null;
  const compare = !r.last
    ? 'Your first session with these exercises. Next time you will see how it compares.'
    : date === today && r.sets < r.last.sets
      ? `Last similar session (${fmtShort(r.last.date)}): ${r.last.volume ? `${num(r.last.volume)} kg in ` : ''}${r.last.sets} sets. You are at ${r.sets} so far.`
    : volumeChange === null
      ? `Last similar session was on ${fmtShort(r.last.date)}: ${r.last.sets} sets.`
      : `Last similar session (${fmtShort(r.last.date)}): ${num(r.last.volume)} kg in ${r.last.sets} sets. ${volumeChange === 0 ? 'The same total this time.' : `${volumeChange > 0 ? 'Up' : 'Down'} ${num(Math.abs(volumeChange))} kg this time.`}`;

  root.innerHTML = `
    <header class="top with-back">${back}<div><div class="eyebrow">${esc(longDate(date))}</div><h1>Workout recap</h1></div></header>
    <div class="card hero">
      <div class="eyebrow">${date === today ? 'Done today' : 'Done that day'}</div>
      <div class="stats three">
        <div><b>${r.sets}</b><span>sets</span></div>
        <div><b>${r.exercises.length}</b><span>exercises</span></div>
        <div><b>${r.volume ? num(r.volume) : '–'}</b><span>kg lifted</span></div>
      </div>
      ${r.volume ? `<p class="small muted">${pictured(r.volume)} Weight × reps of every completed set.</p>` : '<p class="small muted">No weighted sets, so there is no kg total for this session.</p>'}
      <p>${esc(compare)}</p>
      <button class="btn wide" data-a="share">${ICON.share} Share this workout</button>
      <p class="small muted">Sends a picture of this card: your totals, new bests, muscles worked and your name. You can change the name in Settings.</p>
    </div>
    ${
      bests.length
        ? `<div class="card best-card"><h3>${bests.length} new best${bests.length === 1 ? '' : 's'}</h3>
            ${bests.map((e) => `<div class="row"><span>${esc(nameOf(e.ex))}</span><b>${bestLabel(e)[0]}<span class="small muted"> from ${bestLabel(e)[1]}</span></b></div>`).join('')}
          </div>`
        : ''
    }
    <div class="card"><h3>Muscles worked</h3>${bodyMapHtml()}</div>
    <h3>Exercises</h3>
    <div class="card list">${r.exercises.map(exerciseRow).join('')}</div>
    <div class="row gap nav2"><a class="btn ghost" href="#/stats">All stats</a><a class="btn" href="#/">Done</a></div>`;

  const load = muscleLoad(days, date, date, hlOf).load;
  const map = mountBodyMap(root, load);
  root.onclick = async (e) => {
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (a === 'share') {
      const message = await shareRecap({ name: cardName(), recap: r, load, nameOf, valueOf: (b) => bestLabel(b)[0] });
      if (message) toast(message, 5000);
    } else if (a === 'map-front') map.view('front');
    else if (a === 'map-back') map.view('back');
  };
  return () => {
    root.onclick = null;
    map.dispose();
  };
}
