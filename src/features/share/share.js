// A shared workout card travels inside its own link: the numbers are packed into the
// address, so nothing is stored on a server and the page needs no sign-in to show it.
// Everything read back from a link is treated as untrusted and checked field by field.
import { REGIONS } from '../analytics/insights.js';

const REGION_IDS = REGIONS.map(([id]) => id);
const text = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f]/g, '').trim().slice(0, max) : '');
const count = (v, max) => (Number.isFinite(v) && v >= 0 ? Math.min(max, Math.round(v)) : 0);

/** Makes a card from whatever was given, keeping only fields of the right shape and size. */
export function cleanCard(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const date = /^\d{4}-\d{2}-\d{2}$/.test(raw.d) ? raw.d : '';
  const sets = count(raw.s, 999);
  if (!date || !sets) return null;
  const muscles = {};
  for (const id of REGION_IDS) {
    const level = count(raw.m?.[id], 9);
    if (level) muscles[id] = level;
  }
  return {
    name: text(raw.n, 30),
    date,
    sets,
    exercises: count(raw.x, 99),
    volume: count(raw.k, 999999),
    bests: (Array.isArray(raw.b) ? raw.b : [])
      .slice(0, 3)
      .map((b) => [text(b?.[0], 40), text(b?.[1], 16)])
      .filter(([title]) => title),
    muscles,
  };
}

const toBase64Url = (s) => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromBase64Url = (s) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)));

/** A recap (from sessionRecap) as the short code that goes in the link. */
export function encodeCard({ name = '', recap, load = {}, nameOf, unitOf }) {
  const most = Math.max(0, ...Object.values(load));
  const m = {};
  for (const id of REGION_IDS) if (load[id] > 0) m[id] = Math.max(1, Math.round((load[id] / most) * 9));
  const b = recap.exercises
    .filter((e) => e.best)
    .slice(0, 3)
    .map((e) => [nameOf(e.ex), `${e.value} ${e.measure === 'kg' ? 'kg' : unitOf(e.ex)}`]);
  const raw = { n: name, d: recap.date, s: recap.sets, x: recap.exercises.length, k: Math.round(recap.volume || 0), b, m };
  return toBase64Url(JSON.stringify(cleanCard(raw) ? raw : {}));
}

/** The card a link code holds, or null if the code is damaged or made up. */
export function decodeCard(code) {
  try {
    return cleanCard(JSON.parse(fromBase64Url(code)));
  } catch {
    return null;
  }
}

export const regionTitle = (id) => REGIONS.find(([r]) => r === id)?.[1] ?? id;
/** The card's muscles, most worked first, as titles. */
export const topMuscles = (card, n = 3) =>
  Object.entries(card.muscles)
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([id]) => regionTitle(id));
