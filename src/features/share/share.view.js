// The public page for a shared workout card (#/s/<code>). It is shown to anyone with the
// link, signed in or not, and reads nothing from any account: the card is in the link.
import { ICON, esc } from '../../shared/ui.js';
import { bodyMapHtml, mountBodyMap } from '../analytics/bodymap.js';
import { cardImage } from './share-image.js';
import { decodeCard, encodeCard, topMuscles } from './share.js';

const longDate = (key) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
};

export function shareView(root, code, { signedIn = false } = {}) {
  const card = decodeCard(code);
  const pitch = `
    <div class="pitch">
      <h2>${signedIn ? 'Back to your own plan' : 'Start your journey'}</h2>
      ${signedIn ? '' : '<p class="muted">Forge builds a workout and diet plan around your goal, your equipment and your injuries, shows every exercise as a 3D demo, and tracks your progress. It is free.</p>'}
      <a class="btn wide" href="#/">${signedIn ? 'Open Forge' : 'Start your journey'}</a>
    </div>`;
  if (!card) {
    root.innerHTML = `
      <div class="shared">
        <div class="eyebrow">Forge</div>
        <h1>This link is incomplete</h1>
        <p class="muted">The workout card could not be read. Ask for the link to be sent again.</p>
        ${pitch}
      </div>`;
    return;
  }
  const worked = Object.keys(card.muscles).length > 0;
  root.innerHTML = `
    <div class="shared">
      <div class="card share-card">
        <div class="row"><span class="brand">Forge</span><span class="small muted">${esc(longDate(card.date))}</span></div>
        <h1>${card.name ? `${esc(card.name)}’s workout` : 'Workout done'}</h1>
        <div class="stats three">
          <div><b>${card.sets}</b><span>sets</span></div>
          <div><b>${card.exercises}</b><span>exercises</span></div>
          <div><b>${card.volume ? card.volume.toLocaleString() : '–'}</b><span>kg lifted</span></div>
        </div>
        ${
          card.bests.length
            ? `<div class="share-bests"><div class="eyebrow">New personal best${card.bests.length === 1 ? '' : 's'}</div>
                ${card.bests.map(([title, value]) => `<div class="row"><span>${esc(title)}</span><b>${esc(value)}</b></div>`).join('')}</div>`
            : ''
        }
        ${worked ? `<div class="eyebrow">Muscles worked</div><p class="share-muscles">${esc(topMuscles(card, 4).join(' · '))}</p>${bodyMapHtml()}` : ''}
      </div>
      ${pitch}
    </div>`;
  if (!worked) return;
  const map = mountBodyMap(root, card.muscles);
  // The public page shows the figure and the muscle names, not the list of set counts.
  root.querySelector('[data-map-list]').hidden = true;
  root.onclick = (e) => {
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (a === 'map-front') map.view('front');
    else if (a === 'map-back') map.view('back');
  };
  return () => {
    root.onclick = null;
    map.dispose();
  };
}

/**
 * Shares a recap: the phone's share sheet with the picture and the link where the browser
 * allows it, the link alone where it does not, and a copied link as the last resort.
 * Returns a short message to show the person, or '' when the share sheet took over.
 */
export async function shareRecap({ name, recap, load, nameOf, unitOf }) {
  const code = encodeCard({ name, recap, load, nameOf, unitOf });
  const card = decodeCard(code);
  if (!card) return 'There is nothing to share for this day yet.';
  const url = `${location.origin}/#/s/${code}`;
  const text = `${card.sets} set${card.sets === 1 ? '' : 's'}, ${card.exercises} exercise${card.exercises === 1 ? '' : 's'}${card.volume ? `, ${card.volume.toLocaleString()} kg lifted` : ''}${card.bests.length ? ` and ${card.bests.length} new best${card.bests.length === 1 ? '' : 's'}` : ''}. See my workout on Forge:`;
  try {
    const blob = await cardImage(card, { dateText: longDate(card.date), host: location.host });
    const file = blob && new File([blob], `forge-workout-${card.date}.png`, { type: 'image/png' });
    if (file && navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], text: `${text} ${url}` });
      return '';
    }
    if (navigator.share) {
      await navigator.share({ title: 'My workout on Forge', text, url });
      return '';
    }
  } catch (err) {
    if (err?.name === 'AbortError') return '';
  }
  try {
    await navigator.clipboard.writeText(`${text} ${url}`);
    return 'Link copied. Paste it into any chat.';
  } catch {
    return url;
  }
}

export const SHARE_ICON = ICON.share;
