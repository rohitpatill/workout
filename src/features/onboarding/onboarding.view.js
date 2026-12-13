// Onboarding wizard: one step per screen, rendered from questions.js. The same screen is
// used to edit the answers later (#/profile).
import { user } from '../auth/auth.js';
import { ICON, esc } from '../../shared/ui.js';
import { DEFAULTS, HEALTH_FLAGS, INJURY_AREAS, INJURY_SIDES, INJURY_STATUS, STEPS } from './questions.js';
import { fitnessProfile, saveFitnessProfile } from './onboarding.api.js';

const label = (options, value) => options.find((o) => o[0] === value)?.[1] ?? '';

// ---------- field renderers ----------

const choice = (f, a) => `
  <fieldset class="q">
    ${f.label ? `<legend>${esc(f.label)}</legend>` : ''}
    <div class="opts ${f.inline ? 'inline' : ''}">
      ${f.options
        .map(
          ([value, text, desc]) => `
        <button type="button" class="opt ${a[f.key] === value ? 'on' : ''}" data-set="${f.key}" data-value="${esc(value)}" aria-pressed="${a[f.key] === value}">
          <b>${esc(text)}</b>${desc ? `<span>${esc(desc)}</span>` : ''}
        </button>`,
        )
        .join('')}
    </div>
  </fieldset>`;

const number = (f, a) => `
  <label class="q"><span class="qlabel">${esc(f.label)}${f.optional ? ' <i>optional</i>' : ''}</span>
    <span class="field"><input type="number" inputmode="decimal" data-input="${f.key}" min="${f.min}" max="${f.max}" step="${f.step}" value="${a[f.key] ?? ''}" /><span>${esc(f.unit)}</span></span>
  </label>`;

const text = (f, a) => `
  <label class="q"><span class="qlabel">${esc(f.label)}${f.optional ? ' <i>optional</i>' : ''}</span>
    <textarea data-input="${f.key}" rows="3" maxlength="${f.max}" placeholder="${esc(f.placeholder ?? '')}">${esc(a[f.key] ?? '')}</textarea>
  </label>`;

const flags = (f, a) => `
  <div class="opts">
    ${f.options
      .map(([value, text]) => {
        const on = a[f.key].includes(value);
        return `<button type="button" class="opt check-opt ${on ? 'on' : ''}" data-flag="${f.key}" data-value="${value}" aria-pressed="${on}"><b>${esc(text)}</b></button>`;
      })
      .join('')}
  </div>`;

const injuries = (_f, a) => `
  <div class="opts">
    ${INJURY_AREAS.map(([area, text, sided]) => {
      const inj = a.injuries.find((i) => i.area === area);
      const pick = (field, options) =>
        `<div class="mini">${options.map(([value, t]) => `<button type="button" class="chip ${inj[field] === value ? 'on' : ''}" data-inj="${area}" data-field="${field}" data-value="${value}" aria-pressed="${inj[field] === value}">${esc(t)}</button>`).join('')}</div>`;
      return `
        <div class="opt-group ${inj ? 'on' : ''}">
          <button type="button" class="opt check-opt ${inj ? 'on' : ''}" data-inj-toggle="${area}" aria-pressed="${!!inj}"><b>${esc(text)}</b></button>
          ${inj ? `${sided ? pick('side', INJURY_SIDES) : ''}${pick('status', INJURY_STATUS)}<p class="small muted">${esc(INJURY_STATUS.find((s) => s[0] === inj.status)[2])}</p>` : ''}
        </div>`;
    }).join('')}
  </div>`;

const RENDER = { choice, number, text, flags, injuries };

// ---------- validation and summary ----------

function problem(step, a) {
  for (const f of step.fields) {
    const v = a[f.key];
    if (f.type === 'choice' && (v === undefined || v === null)) return `Choose an option for "${f.label ?? step.title}".`;
    if (f.type === 'number') {
      if (v === undefined || v === null || v === '') {
        if (!f.optional) return `Enter your ${f.label.toLowerCase()}.`;
      } else if (Number.isNaN(v) || v < f.min || v > f.max) return `${f.label} must be between ${f.min} and ${f.max} ${f.unit}.`;
    }
  }
  return '';
}

// Things the person should hear before training, based on what they told us.
function cautions(a) {
  const out = [];
  const painful = a.injuries.filter((i) => i.status === 'painful').map((i) => label(INJURY_AREAS, i.area).toLowerCase());
  const unchecked = a.injuries.filter((i) => i.status === 'mild').map((i) => label(INJURY_AREAS, i.area).toLowerCase());
  if (painful.length) out.push(`You marked your ${painful.join(', ')} as painful now. See a doctor or physiotherapist before training. Your plan will leave out exercises that load that area.`);
  if (unchecked.length) out.push(`Your ${unchecked.join(', ')} has not been checked by a professional. Get it looked at, and stop any exercise that causes pain there.`);
  if (a.health_flags.length) out.push(`You ticked a health condition (${a.health_flags.map((h) => label(HEALTH_FLAGS, h).toLowerCase()).join(', ')}). Get your doctor's approval before starting this or any exercise plan.`);
  if (a.age < 18) out.push('You are under 18. Use this app only with a parent or guardian and a qualified coach.');
  return out;
}

function summary(a) {
  const pick = (stepId, key) => label(STEPS.find((s) => s.id === stepId).fields.find((f) => f.key === key).options, a[key]);
  const rows = [
    ['About you', `${pick('basics', 'sex')}, ${a.age} years, ${a.height_cm} cm, ${a.weight_kg} kg`],
    ['Goal', `${pick('goal', 'goal')}${a.target_weight_kg ? `, target ${a.target_weight_kg} kg` : ''}, ${pick('goal', 'timeline_months')}`],
    ['Experience', pick('experience', 'experience')],
    ['Schedule', `${a.days_per_week} days a week, ${a.session_minutes} minutes`],
    ['Equipment', pick('equipment', 'equipment')],
    ['Injuries', a.injuries.length ? a.injuries.map((i) => `${label(INJURY_AREAS, i.area)}${i.side ? ` (${i.side})` : ''}: ${label(INJURY_STATUS, i.status).toLowerCase()}`).join('; ') : 'None'],
    ['Health', a.health_flags.length ? a.health_flags.map((h) => label(HEALTH_FLAGS, h)).join('; ') : 'Nothing reported'],
    ['Food', `${pick('diet', 'diet')}${a.food_avoid ? `. Avoids: ${a.food_avoid}` : ''}`],
  ];
  return `<dl class="summary">${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`;
}

// ---------- the screen ----------

export function onboardingView(root, { editing = false, onDone } = {}) {
  const existing = fitnessProfile();
  const a = { ...DEFAULTS, ...(existing ? structuredClone(existing) : {}) };
  let i = 0;
  let message = '';
  let saving = false;
  const last = STEPS.length; // index of the review step

  const paint = () => {
    const step = STEPS[i];
    const review = i === last;
    root.innerHTML = `
      <div class="wizard">
        <div class="wizard-top">
          ${i > 0 ? `<button class="back" data-a="back" aria-label="Previous step">${ICON.back}</button>` : editing ? `<a class="back" href="#/progress" aria-label="Cancel">${ICON.back}</a>` : '<span class="back ghosted"></span>'}
          <div class="bar"><i style="width:${((i + 1) / (last + 1)) * 100}%"></i></div>
          <span class="small muted">${i + 1}/${last + 1}</span>
        </div>
        <div class="eyebrow">${editing ? 'Your profile' : 'Set up your plan'}</div>
        <h1>${review ? 'Check your answers' : esc(step.title)}</h1>
        ${review ? `${summary(a)}${cautions(a).map((c) => `<div class="card note"><b>Please note</b><p>${esc(c)}</p></div>`).join('')}` : `${step.intro ? `<p class="muted">${esc(step.intro)}</p>` : ''}${step.fields.map((f) => RENDER[f.type](f, a)).join('')}`}
        <p class="small warn" role="alert">${esc(message)}</p>
        <button class="btn wide" data-a="${review ? 'save' : 'next'}" ${saving ? 'disabled' : ''}>${review ? (saving ? 'Saving…' : 'Save and continue') : 'Next'}</button>
      </div>`;
    window.scrollTo(0, 0);
  };

  const repaintKeepingScroll = () => {
    const y = window.scrollY;
    paint();
    window.scrollTo(0, y);
  };

  root.oninput = (e) => {
    const key = e.target.dataset.input;
    if (!key) return;
    const field = STEPS[i].fields.find((f) => f.key === key);
    if (field.type === 'number') a[key] = e.target.value === '' ? null : parseFloat(e.target.value);
    else a[key] = e.target.value;
  };

  root.onclick = async (e) => {
    const t = e.target.closest('button');
    if (!t) return;
    const d = t.dataset;
    if (d.set) {
      const field = STEPS[i].fields.find((f) => f.key === d.set);
      a[d.set] = field.numeric ? Number(d.value) : d.value;
    } else if (d.flag) {
      a[d.flag] = a[d.flag].includes(d.value) ? a[d.flag].filter((v) => v !== d.value) : [...a[d.flag], d.value];
    } else if (d.injToggle) {
      const sided = INJURY_AREAS.find((x) => x[0] === d.injToggle)[2];
      a.injuries = a.injuries.some((x) => x.area === d.injToggle) ? a.injuries.filter((x) => x.area !== d.injToggle) : [...a.injuries, { area: d.injToggle, ...(sided ? { side: 'both' } : {}), status: 'mild' }];
    } else if (d.inj) {
      a.injuries.find((x) => x.area === d.inj)[d.field] = d.value;
    } else if (d.a === 'back') {
      i -= 1;
      message = '';
      paint();
      return;
    } else if (d.a === 'next') {
      message = problem(STEPS[i], a);
      if (!message) i += 1;
      paint();
      return;
    } else if (d.a === 'save') {
      saving = true;
      message = '';
      paint();
      try {
        await saveFitnessProfile(a, user().id);
        onDone?.();
      } catch (err) {
        saving = false;
        message = `Could not save: ${err.message}`;
        paint();
      }
      return;
    } else return;
    message = '';
    repaintKeepingScroll();
  };

  paint();
  return () => {
    root.onclick = root.oninput = null;
  };
}

// #/profile: edit the answers later.
export const profileView = (root) =>
  onboardingView(root, {
    editing: true,
    onDone: () => {
      location.hash = '#/progress';
    },
  });
