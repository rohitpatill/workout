// The muscle map: the 3D figure coloured by how much each muscle region was worked, with
// the same numbers as a list underneath (the list is what a screen reader gets).
import { esc } from '../../shared/ui.js';
import { REGIONS } from './insights.js';

// The busiest region is fully lit; any region that was worked at all is visibly tinted.
const levels = (load) => {
  const most = Math.max(0, ...Object.values(load));
  return Object.fromEntries(Object.entries(load).map(([region, v]) => [region, v > 0 ? 0.3 + (0.7 * v) / most : 0]));
};
const amount = (v) => (Number.isInteger(v) ? String(v) : v.toFixed(1));

export const bodyMapHtml = () => `
  <div class="viewer bodymap">
    <div class="canvas" role="img" aria-label="Body figure coloured by muscles worked. The list below has the same numbers."></div>
    <div class="vctl"><button data-a="map-front" class="wide">Front</button><button data-a="map-back" class="wide">Back</button></div>
    <div class="vhint">Swipe sideways to turn</div>
  </div>
  <div data-map-list></div>`;

const listHtml = (load, empty) => {
  const worked = REGIONS.filter(([id]) => load[id] > 0).sort((a, b) => load[b[0]] - load[a[0]]);
  const rested = REGIONS.filter(([id]) => !load[id]).map(([, title]) => title.toLowerCase());
  if (!worked.length) return `<p class="muted small">${esc(empty)}</p>`;
  const most = load[worked[0][0]];
  return `
    ${worked.map(([id, title]) => `<div class="hbar"><span>${title}</span><div class="bar"><i style="width:${(load[id] / most) * 100}%"></i></div><b>${amount(load[id])}</b></div>`).join('')}
    <p class="small muted">Sets, counting 1 for the main muscle of an exercise and ½ for muscles that help.${rested.length ? ` Not worked: ${esc(rested.join(', '))}.` : ''}</p>`;
};

/**
 * Starts the map inside an element holding bodyMapHtml(). The 3D engine is downloaded on
 * first use; until then (and if it never arrives) the list alone is shown.
 */
export function mountBodyMap(host, load, empty = 'No sets logged in this period.') {
  const viewerEl = host.querySelector('.bodymap');
  const list = host.querySelector('[data-map-list]');
  let map = { setHeat() {}, setView() {}, dispose() {} };
  let closed = false;
  let current = load;
  list.innerHTML = listHtml(current, empty);
  const open = ({ createBodyMap }) => {
    if (closed) return;
    map.dispose();
    map = createBodyMap(viewerEl.querySelector('.canvas'), levels(current), { onLost: () => import('../viewer3d/viewer.js').then(open) });
  };
  import('../viewer3d/viewer.js').then(open);
  return {
    update(next, emptyText = empty) {
      current = next;
      map.setHeat(levels(next));
      list.innerHTML = listHtml(next, emptyText);
    },
    view: (name) => map.setView(name),
    dispose() {
      closed = true;
      map.dispose();
    },
  };
}
