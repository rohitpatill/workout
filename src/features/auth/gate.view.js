// Screens shown instead of the app while a signed-in user is not yet allowed in:
// the notice to accept, the access request, and the waiting / refused states.
import { GATE, acceptNotice, currentProfile, refreshProfile, requestAccess, signOut } from './auth.js';
import { NOTICE } from './notice.js';
import { ICON, esc } from '../../shared/ui.js';

export const noticeHtml = () => `
  <p class="muted">${esc(NOTICE.intro)}</p>
  ${NOTICE.points.map(([head, body]) => `<div class="notice-point"><b>${esc(head)}</b><p>${esc(body)}</p></div>`).join('')}`;

const account = () => {
  const p = currentProfile();
  return `<p class="small muted gate-account">Signed in as ${esc(p?.email ?? '')} · <button class="linkish" data-a="signout">Sign out</button></p>`;
};

const SCREENS = {
  [GATE.NOTICE]: () => `
    <div class="eyebrow">Important</div>
    <h1>${esc(NOTICE.title)}</h1>
    ${noticeHtml()}
    <label class="check"><input type="checkbox" id="agree" /><span>${esc(NOTICE.confirm)}</span></label>
    <button class="btn wide" data-a="accept" disabled>Continue</button>`,
  [GATE.NEW]: () => `
    <div class="eyebrow">One more step</div>
    <h1>Request access</h1>
    <p class="muted">This app is open to invited people only. Send a request and you can start as soon as it is approved.</p>
    <button class="btn wide" data-a="request">Request access</button>`,
  [GATE.PENDING]: () => `
    <div class="eyebrow">Request sent</div>
    <h1>Waiting for approval</h1>
    <p class="muted">Your request has been sent. You will be able to use the app once it is approved.</p>
    <button class="btn ghost wide" data-a="check">Check again</button>`,
  [GATE.REJECTED]: () => `
    <div class="eyebrow">Access</div>
    <h1>Request not approved</h1>
    <p class="muted">Your request to use this app was not approved. If you think this is a mistake, contact the person who shared the app with you.</p>`,
  [GATE.NO_PROFILE]: () => `
    <div class="eyebrow">Account</div>
    <h1>Setting up your account</h1>
    <p class="muted">Your account could not be loaded. Check your connection and try again.</p>
    <button class="btn ghost wide" data-a="check">Try again</button>`,
};

export function noticeView(root) {
  root.innerHTML = `
    <header class="top with-back"><a class="back" href="#/settings" aria-label="Back">${ICON.back}</a><div><div class="eyebrow">Important</div><h1>About this plan</h1></div></header>
    <div class="card notice">${noticeHtml()}</div>`;
}

export function gateView(root, state) {
  root.innerHTML = `<div class="gate">${SCREENS[state]()}<p class="small" id="gate-msg" role="status"></p>${account()}</div>`;
  const msg = root.querySelector('#gate-msg');
  const run = async (btn, action) => {
    btn.disabled = true;
    msg.textContent = '';
    try {
      await action();
    } catch (err) {
      msg.textContent = `That did not work: ${err.message}`;
      btn.disabled = false;
    }
  };
  root.onchange = (e) => {
    if (e.target.id === 'agree') root.querySelector('[data-a="accept"]').disabled = !e.target.checked;
  };
  root.onclick = (e) => {
    const btn = e.target.closest('[data-a]');
    if (!btn) return;
    const a = btn.dataset.a;
    if (a === 'signout') signOut();
    else if (a === 'accept') run(btn, acceptNotice);
    else if (a === 'request') run(btn, requestAccess);
    else if (a === 'check')
      run(btn, async () => {
        const before = currentProfile()?.status;
        const p = await refreshProfile();
        if (p?.status !== before || state === GATE.NO_PROFILE) window.dispatchEvent(new Event('hashchange'));
        else {
          msg.textContent = 'Not approved yet.';
          btn.disabled = false;
        }
      });
  };
  return () => {
    root.onclick = root.onchange = null;
  };
}
