import { videoUrl } from './exercises.js';
import { backNoteTitle, exerciseInfo } from './exercise-info.js';
import { warmup, dayById } from '../workout/plan.js';
import { itemsOn, setSwap, swapChoices, swapsOn } from '../workout/swap.data.js';
import { allDays, dateKey, dayLog, peekDay, lastSessions, save } from '../../shared/store.js';
import { startRest, stopRest } from '../../shared/timer.js';
import { toast } from '../../shared/toast.js';
import { keepAwake } from '../../shared/awake.js';
import { bestLabel, trainedDates } from '../analytics/analytics.data.js';
import { sessionRecap } from '../analytics/insights.js';
import { checkSet, coach, needsCare, repRange } from '../workout/coach.js';
import { isTraining } from './exercise-meta.js';
import { fitnessProfile } from '../onboarding/onboarding.api.js';
import { followingOriginalPlan } from '../workout/plans.api.js';
import { ICON, esc, fmtShort } from '../../shared/ui.js';

// Which inputs a set row shows, by exercise unit.
const FIELDS = {
  kg: [['w', 'kg', 2.5], ['r', 'reps', 1]],
  reps: [['r', 'reps', 1]],
  sec: [['r', 'sec', 5]],
  min: [['r', 'min', 1]],
};

export function exerciseView(root, [id], query) {
  const ex = exerciseInfo(id);
  if (!ex) {
    location.hash = '#/plan';
    return;
  }
  const date = dateKey();
  // The warm-up is the same every day; `day` in its address is the workout it leads to.
  const warm = query.d === 'warmup';
  const day = warm ? null : dayById(query.d);
  const nextDay = warm ? dayById(query.day) : null;
  const here = warm ? `warmup${nextDay ? `&day=${nextDay.id}` : ''}` : query.d;
  const items = warm ? warmup() : itemsOn(day, date);
  const idx = items.findIndex((i) => i.ex === id);
  // An exercise that was swapped out today leads to the one taking its place.
  if (idx < 0 && day && swapsOn(date)[id]) {
    location.replace(`#/ex/${swapsOn(date)[id]}?d=${query.d}`);
    return;
  }
  const item = items[idx] ?? { sets: 3, reps: '10', rest: 60 };
  const prev = items[idx - 1];
  const next = items[idx + 1];
  // Swapping is offered for the exercises of a plan day, by the id the plan lists.
  const planned = item.from ?? id;
  const choices = day && idx >= 0 ? swapChoices(planned, day, date).filter((c) => c.id !== id) : [];
  const canSwap = choices.length > 0 || !!item.from;
  const unit = ex.unit ?? 'kg';
  const fields = FIELDS[unit];
  // Enough earlier sessions for the coach to tell a bad day from a trend.
  let sessions = lastSessions(id, date, 8, { warm });
  let last = sessions[0] ?? null;
  // The original plan was written around a lower-back history.
  const injuries = fitnessProfile()?.injuries ?? (followingOriginalPlan() ? [{ area: 'lower_back' }] : []);
  const coaching = { careful: needsCare(id, fitnessProfile(), injuries), grow: !warm && unit !== 'min' && isTraining(id) };

  // Where the person goes after this exercise; shown under the sets once they are all done.
  const onward = (cls = '') =>
    next
      ? `<a class="btn ${cls}" href="#/ex/${next.ex}?d=${here}">Next: ${esc(exerciseInfo(next.ex).name)} ${ICON.chev}</a>`
      : `<a class="btn ${cls}" data-a="finish" href="${day ?? nextDay ? `#/day/${(day ?? nextDay).id}` : '#/plan'}">${nextDay ? `Go to the workout ${ICON.chev}` : 'Finish'}</a>`;

  root.innerHTML = `
    <header class="top with-back"><button class="back" data-a="back" aria-label="Back">${ICON.back}</button><div><div class="eyebrow">${esc(ex.muscles)}</div><h1>${esc(ex.name)}</h1></div></header>
    <div class="viewer">
      <div class="canvas"></div>
      <div class="cue"></div>
      <div class="vzoom">
        <button data-a="zin" aria-label="Zoom in">+</button>
        <button data-a="zout" aria-label="Zoom out">−</button>
      </div>
      <div class="vctl">
        <button data-a="play" aria-label="Pause or play">${ICON.pause}</button>
        <button data-a="speed" aria-label="Change speed">1×</button>
        <button data-a="view" class="wide" aria-label="Change camera angle">3D</button>
        <button data-a="full" aria-label="Full screen view">${ICON.expand}</button>
      </div>
      <div class="vhint">Swipe sideways to rotate</div>
    </div>
    <div class="target"><b>${item.sets} × ${esc(item.reps)}</b>${item.rest ? `<span>Rest ${item.rest} s</span>` : ''}<span>${esc(ex.equip)}</span>${canSwap ? '<button class="swap" data-a="swap">Swap exercise</button>' : ''}</div>
    ${item.from ? `<p class="small muted swapped">In place of ${esc(exerciseInfo(item.from).name)} for today.</p>` : ''}
    <section class="card" id="logger"></section>
    <section class="card"><h3>How to do it</h3><ol class="steps">${ex.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol></section>
    <section class="card"><h3>Avoid</h3><ul class="avoid">${ex.avoid.map((s) => `<li>${esc(s)}</li>`).join('')}</ul></section>
    ${ex.back ? `<section class="card note"><b>${backNoteTitle()}</b><p>${esc(ex.back)}</p></section>` : ''}
    <a class="btn ghost wide" href="${videoUrl(ex.name)}" target="_blank" rel="noopener">Watch a real video demo</a>
    <div class="row gap nav2">
      ${prev ? `<a class="btn ghost" href="#/ex/${prev.ex}?d=${here}">${ICON.back} Previous</a>` : '<span></span>'}
      ${onward()}
    </div>
    ${
      canSwap
        ? `<div class="swap-sheet" hidden>
            <div class="sheet-body" role="dialog" aria-label="Swap exercise">
              <div class="row"><h3>Swap for today</h3><button class="back" data-a="swap-close" aria-label="Close">${ICON.close}</button></div>
              <p class="small muted">Machine taken, or it does not feel right? Pick another exercise for the same muscles. Your plan stays as it is; this changes today only.</p>
              <div class="list">
                ${item.from ? `<button class="ex-row pick" data-swap="${esc(item.from)}"><span class="grow"><b>${esc(exerciseInfo(item.from).name)}</b><span class="muted small">Back to the exercise in your plan</span></span>${ICON.reset}</button>` : ''}
                ${choices
                  .map((c) => {
                    const o = exerciseInfo(c.id);
                    return `<button class="ex-row pick" data-swap="${esc(c.id)}"><span class="grow"><b>${esc(o.name)}</b><span class="muted small">${esc(o.muscles)} · ${esc(o.equip)}</span>${c.caution ? `<span class="small caution">${esc(c.caution)}</span>` : ''}</span>${ICON.chev}</button>`;
                  })
                  .join('')}
              </div>
            </div>
          </div>`
        : ''
    }`;
  keepAwake(true);

  const cueEl = root.querySelector('.cue');
  // The 3D engine is the largest part of the app, so it is downloaded only when an
  // exercise is opened. Until it arrives the controls act on this stand-in.
  let viewer = { hasGrip: () => false, setPlaying() {}, setSpeed() {}, setView() {}, zoom() {}, setFull() {}, dispose() {} };
  let closed = false;
  let adviceTimer = null;
  const openViewer = ({ createViewer }) => {
    if (closed) return;
    viewer.dispose();
    viewer = createViewer(root.querySelector('.canvas'), ex.anim, {
      highlight: ex.hl,
      // The phone took the 3D memory back while the app was hidden: build it again.
      onLost: () => import('../viewer3d/viewer.js').then(openViewer),
      onPhase: (p) => {
        cueEl.textContent = ex.cue[p];
        cueEl.classList.toggle('down', p === 1);
      },
    });
    viewer.setPlaying(playing);
    viewer.setSpeed(speed);
    viewer.setFull(full);
    if (viewIdx) viewer.setView(VIEWS[viewIdx][0]);
  };
  import('../viewer3d/viewer.js').then(openViewer);

  const logger = root.querySelector('#logger');
  const part = warm ? 'warm' : 'sets';
  const savedSets = () => peekDay(date)?.[part]?.[id] ?? [];
  const rows = () => Math.max(item.sets, savedSets().length);
  const ghost = (i, key) => {
    const s = last?.sets[Math.min(i, last.sets.length - 1)];
    return s?.[key] ?? '';
  };
  const lastText = () => last.sets.map((s) => (unit === 'kg' ? `${s.w ?? '–'}×${s.r ?? '–'}` : (s.r ?? '–'))).join(', ');
  // A wrong number noticed at the next session can still be put right.
  let editingLast = false;
  const pastRows = () =>
    `<div class="past"><p class="small muted">Correct what you logged on ${fmtShort(last.date)}.</p>${last.sets
      .map((s, j) => `<div class="set"><span class="setn">${j + 1}</span>${fields.map(([key, label, step]) => `<label><input type="number" inputmode="decimal" step="${step}" min="0" data-past="${j}" data-k="${key}" value="${s[key] ?? ''}" /><span>${label}</span></label>`).join('')}</div>`)
      .join('')}</div>`;
  const correctPast = (input) => {
    const v = parseFloat(input.value);
    const j = Number(input.dataset.past);
    if (Number.isNaN(v)) {
      input.value = last.sets[j][input.dataset.k] ?? '';
      return;
    }
    const log = dayLog(last.date);
    const list = (warm && log.warm?.[id]) || log.sets[id];
    const s = list.filter((x) => x.done)[j];
    s[input.dataset.k] = v;
    // Judged against the sessions before it.
    delete s.odd;
    delete s.sure;
    if (checkSet(id, item, sessions.slice(1), s)) s.odd = true;
    save();
    readPast();
    logger.querySelector('.last').textContent = lastText();
    clearTimeout(adviceTimer);
    adviceTimer = setTimeout(paintAdvice, 300);
  };
  const readPast = () => {
    sessions = lastSessions(id, date, 8, { warm });
    last = sessions[0] ?? null;
  };
  const paintLogger = () => {
    const saved = savedSets();
    const n = rows();
    logger.innerHTML = `
      <div class="row"><h3>Log your sets</h3><span class="small muted">${last ? `Last time (${fmtShort(last.date)}): <span class="last">${lastText()}</span> <button class="link" data-a="past" aria-expanded="${editingLast}">${editingLast ? 'Close' : 'Edit'}</button>` : 'First session'}</span></div>
      ${editingLast ? pastRows() : ''}
      <p class="coach" hidden></p>
      ${Array.from({ length: n }, (_, i) => {
        const s = saved[i] ?? {};
        return `<p class="hint" data-hint="${i}" hidden></p><div class="set ${s.done ? 'done' : ''}" data-i="${i}">
          <span class="setn">${i + 1}</span>
          ${fields.map(([key, label, step]) => `<label><input type="number" inputmode="decimal" step="${step}" min="0" data-k="${key}" value="${s[key] ?? ''}" /><span>${label}</span></label>`).join('')}
          <button class="tick" data-a="done" aria-label="Mark set ${i + 1} done" aria-pressed="${!!s.done}">${ICON.check}</button>
        </div><div class="ask" data-ask="${i}" hidden></div>`;
      }).join('')}
      ${idx >= 0 && saved.length >= n && saved.every((s) => s?.done) ? onward('wide onward') : ''}
      <button class="btn ghost small" data-a="add">+ Add set</button>`;
    paintAdvice();
  };
  const setText = (s) => (unit === 'kg' ? `${s.w ?? '–'} kg × ${s.r ?? '–'}` : String(s.r ?? '–'));
  // The coach's part of the list: what to aim for, why, and a question about any entry that
  // looks mistyped. It is filled in without rebuilding the rows, so correcting a number
  // changes the advice for the next set while the person is still in the list.
  const paintAdvice = () => {
    const saved = savedSets();
    const n = rows();
    const plan = coach(id, item, sessions, saved, n, date, coaching);
    const range = repRange(item.reps);
    let current = saved.findIndex((s) => !s?.done);
    if (current < 0) current = saved.length;
    const show = (el, html) => {
      if (!el) return;
      el.hidden = !html;
      if (el.innerHTML !== html) el.innerHTML = html;
    };
    show(logger.querySelector('.coach'), esc(plan.header));
    for (let i = 0; i < n; i++) {
      const aim = plan.sets[i] ?? {};
      for (const input of logger.querySelectorAll(`.set[data-i="${i}"] input`)) {
        const key = input.dataset.k;
        input.placeholder = key === 'w' ? (aim.w ?? '') : aim.r || ghost(i, key) || (unit === 'kg' && range ? (range[0] === range[1] ? range[0] : `${range[0]}–${range[1]}`) : '');
      }
      show(logger.querySelector(`[data-hint="${i}"]`), i === current ? esc(aim.hint ?? '') : '');
      const s = saved[i];
      const fix = s?.odd ? checkSet(id, item, sessions, s)?.fix : null;
      show(
        logger.querySelector(`[data-ask="${i}"]`),
        s?.odd
          ? `<p>Is ${esc(setText(s))} right? It is far from your usual, so it does not count until you check it.</p><div class="row gap">${fix ? `<button class="btn small" data-a="fix">Change to ${esc(setText(fix))}</button>` : ''}<button class="btn ghost small" data-a="sure">Yes, it is right</button></div>`
          : '',
      );
    }
  };
  // Marks an entry that looks like a typing mistake, so that it neither steers the coach nor
  // becomes a best before the person has looked at it (analytics.js skips it too).
  const judge = (s) => {
    if (s.done && checkSet(id, item, sessions, s)) s.odd = true;
    else delete s.odd;
  };
  // Tells the person when what they just did changed today's best, up or back down.
  const announce = (before, corrected) => {
    const best = bestToday();
    const [now, was] = [best && bestLabel(best)[0], before && bestLabel(before)[0]];
    if (now === was) return;
    if (now && !(corrected && was)) toast(`New best: ${now} (was ${bestLabel(best)[1]})`);
    else if (corrected) toast(now ? `Corrected. Today’s best is ${now}` : 'Corrected. That set is no longer a new best');
  };
  // After a set is ticked, the next one (or the way onward) must not be left behind the rest
  // timer or below the screen.
  const showNext = () => {
    const el = logger.querySelector('.set:not(.done)') ?? logger.querySelector('.onward');
    if (!el) return;
    const covered = Math.min(...['#dock .rest:not([hidden])', '#dock .toast:not([hidden])', '.tabs'].map((s) => document.querySelector(s)?.getBoundingClientRect().top ?? innerHeight));
    const hidden = el.getBoundingClientRect().bottom + 12 - covered;
    if (hidden > 0) window.scrollBy({ top: hidden, behavior: 'smooth' });
  };
  // The best set of this exercise today, if it beats every earlier day.
  const bestToday = () => {
    const e = warm ? null : sessionRecap(allDays(), date)?.exercises.find((x) => x.ex === id);
    return e?.best ? e : null;
  };
  const sheet = root.querySelector('.swap-sheet');
  const setAt = (i) => {
    const sets = ((dayLog(date)[part] ??= {})[id] ??= []);
    while (sets.length <= i) sets.push({});
    return sets[i];
  };
  paintLogger();

  let playing = true;
  let speed = 1;
  let full = false;
  let viewIdx = 0;
  const VIEWS = [['default', '3D'], ['front', 'Front'], ['side', 'Side'], ['back', 'Back'], ['top', 'Top'], ['grip', 'Grip']];
  const viewerEl = root.querySelector('.viewer');
  const setFull = (v) => {
    full = v;
    viewerEl.classList.toggle('full', v);
    document.body.classList.toggle('noscroll', v);
    viewer.setFull(v);
    viewerEl.querySelector('[data-a="full"]').innerHTML = v ? ICON.close : ICON.expand;
    viewerEl.querySelector('.vhint').textContent = v ? 'Drag to rotate · pinch to zoom' : 'Swipe sideways to rotate';
  };
  root.onclick = (e) => {
    const pick = e.target.closest('[data-swap]');
    if (pick) {
      setSwap(date, planned, pick.dataset.swap);
      location.replace(`#/ex/${pick.dataset.swap}?d=${query.d}`);
      return;
    }
    if (sheet && e.target === sheet) sheet.hidden = true;
    const btn = e.target.closest('[data-a]');
    if (!btn) return;
    const a = btn.dataset.a;
    if (a === 'back') history.length > 1 ? history.back() : (location.hash = '#/plan');
    else if (a === 'play') {
      playing = !playing;
      viewer.setPlaying(playing);
      btn.innerHTML = playing ? ICON.pause : ICON.play;
    } else if (a === 'speed') {
      speed = speed === 1 ? 0.5 : 1;
      viewer.setSpeed(speed);
      btn.textContent = speed === 1 ? '1×' : '½×';
    } else if (a === 'view') {
      viewIdx = (viewIdx + 1) % VIEWS.length;
      // The hands close-up is only offered when they hold something.
      if (VIEWS[viewIdx][0] === 'grip' && !viewer.hasGrip()) viewIdx = 0;
      viewer.setView(VIEWS[viewIdx][0]);
      btn.textContent = VIEWS[viewIdx][1];
    } else if (a === 'full') setFull(!full);
    else if (a === 'swap') sheet.hidden = false;
    else if (a === 'swap-close') sheet.hidden = true;
    else if (a === 'finish') {
      // The last exercise of a workout leads to the recap once something has been logged.
      if (!warm && query.d && trainedDates().includes(date)) btn.href = '#/recap';
    } else if (a === 'zin') viewer.zoom(0.8);
    else if (a === 'zout') viewer.zoom(1.25);
    else if (a === 'add') {
      setAt(rows());
      save();
      paintLogger();
    } else if (a === 'done') {
      const row = btn.closest('.set');
      const i = Number(row.dataset.i);
      const s = setAt(i);
      // An empty field takes the value from last session, so one tap repeats it.
      for (const input of row.querySelectorAll('input')) {
        // A suggested range such as "14–18" is not a value; only a single number is.
        const text = input.value || (/^\d+(\.\d+)?$/.test(input.placeholder) ? input.placeholder : '');
        const v = parseFloat(text);
        if (!Number.isNaN(v)) s[input.dataset.k] = v;
      }
      const before = bestToday();
      s.done = !s.done;
      judge(s);
      save();
      paintLogger();
      if (!s.done) stopRest();
      else {
        startRest(item.rest);
        announce(before);
        showNext();
      }
    } else if (a === 'past') {
      editingLast = !editingLast;
      paintLogger();
    } else if (a === 'fix' || a === 'sure') {
      const s = setAt(Number(btn.closest('.ask').dataset.ask));
      const before = bestToday();
      const fix = a === 'fix' && checkSet(id, item, sessions, s)?.fix;
      if (fix) Object.assign(s, fix);
      else s.sure = true;
      judge(s);
      save();
      paintLogger();
      announce(before);
    }
  };
  root.onchange = (e) => {
    const input = e.target.closest('.set input');
    if (!input) return;
    if (input.dataset.past) {
      correctPast(input);
      return;
    }
    const s = setAt(Number(input.closest('.set').dataset.i));
    const v = parseFloat(input.value);
    const before = bestToday();
    if (Number.isNaN(v)) delete s[input.dataset.k];
    else s[input.dataset.k] = v;
    delete s.sure;
    judge(s);
    save();
    if (s.done) announce(before, true);
    // A moment later, so nothing moves under a finger already on its way to a button.
    clearTimeout(adviceTimer);
    adviceTimer = setTimeout(paintAdvice, 300);
  };

  // A number still being typed is saved if the phone hides or closes the app.
  const keepTyped = () => {
    const input = document.activeElement;
    if (document.visibilityState === 'hidden' && input?.matches?.('.set input') && root.contains(input) && input.value) root.onchange({ target: input });
  };
  document.addEventListener('visibilitychange', keepTyped);

  const cleanup = () => {
    closed = true;
    clearTimeout(adviceTimer);
    document.removeEventListener('visibilitychange', keepTyped);
    keepAwake(false);
    document.body.classList.remove('noscroll');
    viewer.dispose();
    root.onclick = root.onchange = null;
  };
  // New data from another device only touches the set list; the demo keeps playing.
  cleanup.refresh = () => {
    readPast();
    paintLogger();
  };
  return cleanup;
}
