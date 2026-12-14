// A short message that appears above the tab bar and goes away by itself.
const el = document.createElement('div');
el.className = 'toast';
el.hidden = true;
el.setAttribute('role', 'status');
let timer = null;

export function toast(text, ms = 3500) {
  el.textContent = text;
  el.hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => (el.hidden = true), ms);
}

export const mountToast = (parent) => parent.prepend(el);
