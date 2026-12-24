// Rest timer shown above the tab bar. It survives navigation between screens.
import { pref } from './prefs.js';

// The end-of-rest beeps are booked with the audio clock when the rest starts, so they
// still play on time when the page's own timers are slowed down in the background.
let audio = null;
let beeps = [];
function cancelBeeps() {
  for (const node of beeps) {
    try {
      node.stop();
    } catch {
      /* already finished */
    }
  }
  beeps = [];
}
function bookBeeps(seconds) {
  cancelBeeps();
  if (!pref('sound')) return;
  try {
    audio ??= new (window.AudioContext ?? window.webkitAudioContext)();
    audio.resume();
    [0, 0.25, 0.5].forEach((offset, i) => {
      const at = audio.currentTime + seconds + offset;
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.frequency.value = i === 2 ? 1175 : 880;
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(0.25, at + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + (i === 2 ? 0.35 : 0.15));
      osc.connect(gain).connect(audio.destination);
      osc.start(at);
      osc.stop(at + 0.4);
      beeps.push(osc);
    });
  } catch {
    /* no sound on this device */
  }
}
// The running rest is noted on the device, so it carries on if the phone closes the app.
const KEY = 'forge.rest';
function note() {
  try {
    if (tick) localStorage.setItem(KEY, JSON.stringify({ endsAt, total }));
    else localStorage.removeItem(KEY);
  } catch {
    /* storage unavailable */
  }
}
let endsAt = 0;
let total = 0;
let tick = null;
const el = document.createElement('div');
el.className = 'rest';
el.hidden = true;
el.innerHTML = `
  <div class="rest-row">
    <div><span class="rest-label">Rest</span> <b class="rest-time">0:00</b></div>
    <div class="rest-actions"><button data-t="add">+15 s</button><button data-t="skip">Skip</button></div>
  </div>
  <div class="bar"><i></i></div>`;

function paint() {
  const left = Math.max(0, (endsAt - Date.now()) / 1000);
  const s = Math.ceil(left);
  el.querySelector('.rest-time').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  el.querySelector('.bar i').style.width = `${total ? (left / total) * 100 : 0}%`;
  if (left <= 0) finish(true);
}

function finish(buzz) {
  clearInterval(tick);
  tick = null;
  note();
  if (!buzz) {
    cancelBeeps();
    el.hidden = true;
    return;
  }
  navigator.vibrate?.([200, 100, 200]);
  el.querySelector('.rest-label').textContent = 'Go';
  el.classList.add('rest-done');
  setTimeout(() => {
    if (!tick) el.hidden = true;
  }, 2500);
}

function run() {
  el.hidden = false;
  el.classList.remove('rest-done');
  el.querySelector('.rest-label').textContent = 'Rest';
  clearInterval(tick);
  tick = setInterval(paint, 250);
  note();
  paint();
}

export function startRest(seconds) {
  if (!seconds) return;
  total = seconds;
  endsAt = Date.now() + seconds * 1000;
  bookBeeps(seconds);
  run();
}

/** Ends the rest early, for example when the set that started it is unticked. */
export const stopRest = () => tick && finish(false);

// Picks up a rest that was running when the app was closed.
function resumeRest() {
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (!kept || !(kept.endsAt > Date.now()) || kept.endsAt - Date.now() > 3600000) return;
    ({ endsAt, total } = kept);
    run();
    // Browsers allow sound only after a touch, so the beeps are booked at the first one.
    window.addEventListener('pointerdown', () => tick && bookBeeps((endsAt - Date.now()) / 1000), { once: true });
  } catch {
    /* nothing to pick up */
  }
}

el.addEventListener('click', (e) => {
  const t = e.target.closest('button')?.dataset.t;
  if (t === 'add' && tick) {
    endsAt += 15000;
    total += 15;
    note();
    bookBeeps((endsAt - Date.now()) / 1000);
    paint();
  } else if (t === 'skip') finish(false);
});

export function mountTimer(parent) {
  parent.appendChild(el);
  resumeRest();
}
