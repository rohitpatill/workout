// Draws a shared workout card as a picture, for posting where a link alone is not enough
// (a status or a story). Colours match the app's dark theme.
import { topMuscles } from './share.js';

const W = 1080;
const MIN_H = 1350;
const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

function fit(ctx, text, max) {
  if (ctx.measureText(text).width <= max) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(`${t}…`).width > max) t = t.slice(0, -1);
  return `${t}…`;
}

function box(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}

/** Resolves to a PNG blob of the card. */
export function cardImage(card, { dateText, host }) {
  // The picture grows with what there is to show, so nothing ever overlaps.
  const muscles = topMuscles(card);
  const bestsHeight = card.bests.length ? 30 + 124 * card.bests.length + 50 : 0;
  const H = Math.max(MIN_H, 670 + bestsHeight + (muscles.length ? 130 : 0) + 40 + 230);
  const canvas = Object.assign(document.createElement('canvas'), { width: W, height: H });
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#0d0f13';
  ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(W, 0, 0, W, 0, 900);
  glow.addColorStop(0, 'rgba(255, 122, 61, 0.30)');
  glow.addColorStop(1, 'rgba(255, 122, 61, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#ff7a3d';
  ctx.font = `700 40px ${FONT}`;
  ctx.fillText('FORGE', 80, 130);
  ctx.fillStyle = '#929aab';
  ctx.font = `500 36px ${FONT}`;
  ctx.textAlign = 'right';
  ctx.fillText(dateText, W - 80, 130);
  ctx.textAlign = 'left';

  ctx.fillStyle = '#eef1f6';
  ctx.font = `800 84px ${FONT}`;
  ctx.fillText(fit(ctx, card.name ? `${card.name}’s workout` : 'Workout done', W - 160), 80, 270);

  const tiles = [
    [String(card.sets), 'sets'],
    [String(card.exercises), 'exercises'],
    [card.volume ? card.volume.toLocaleString() : '–', 'kg lifted'],
  ];
  const tw = (W - 160 - 48) / 3;
  tiles.forEach(([value, label], i) => {
    const x = 80 + i * (tw + 24);
    ctx.fillStyle = '#171a21';
    box(ctx, x, 340, tw, 230, 32);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#eef1f6';
    ctx.font = `800 ${value.length > 5 ? 64 : 84}px ${FONT}`;
    ctx.fillText(value, x + tw / 2, 470);
    ctx.fillStyle = '#929aab';
    ctx.font = `500 34px ${FONT}`;
    ctx.fillText(label, x + tw / 2, 528);
  });
  ctx.textAlign = 'left';

  let y = 670;
  if (card.bests.length) {
    ctx.fillStyle = '#ff7a3d';
    ctx.font = `700 34px ${FONT}`;
    ctx.fillText(card.bests.length === 1 ? 'NEW PERSONAL BEST' : 'NEW PERSONAL BESTS', 80, y);
    y += 30;
    for (const [title, value] of card.bests) {
      ctx.fillStyle = '#171a21';
      box(ctx, 80, y, W - 160, 104, 26);
      ctx.fillStyle = '#eef1f6';
      ctx.font = `700 40px ${FONT}`;
      ctx.textAlign = 'right';
      ctx.fillText(value, W - 116, y + 66);
      const used = ctx.measureText(value).width;
      ctx.textAlign = 'left';
      ctx.font = `500 40px ${FONT}`;
      ctx.fillText(fit(ctx, title, W - 160 - 72 - used - 40), 116, y + 66);
      y += 124;
    }
    y += 50;
  }
  if (muscles.length) {
    ctx.fillStyle = '#929aab';
    ctx.font = `700 34px ${FONT}`;
    ctx.fillText('MUSCLES WORKED', 80, y);
    ctx.fillStyle = '#eef1f6';
    ctx.font = `700 56px ${FONT}`;
    ctx.fillText(fit(ctx, muscles.join(' · '), W - 160), 80, y + 78);
  }

  ctx.fillStyle = '#ff7a3d';
  box(ctx, 80, H - 230, W - 160, 150, 40);
  ctx.fillStyle = '#1a0d05';
  ctx.textAlign = 'center';
  ctx.font = `800 46px ${FONT}`;
  ctx.fillText('Start your journey', W / 2, H - 150);
  ctx.font = `500 32px ${FONT}`;
  ctx.fillText(host, W / 2, H - 104);
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}
