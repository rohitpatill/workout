// Shared building blocks for writing animations (see docs/authoring-exercises.md).
// Units are metres, Y is up, the figure faces +Z, side A is +X (the figure's left).
import { chestOf } from './rig.js';

export const rad = (d) => (d * Math.PI) / 180;
export const L = (a, b, t) => (Array.isArray(a) ? a.map((x, i) => x + (b[i] - x) * t) : a + (b - a) * t);
export const add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
export const norm = (a) => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
export const sh = (pelvis, lean) => {
  const c = chestOf(pelvis, lean);
  return [0.2, c[1], c[2]];
};
// Arm from explicit upper-arm and forearm directions (keeps the elbow pinned).
export const UPPER = 0.25;
export const FORE = 0.33;
export const armFK = (S, u, f) => {
  u = norm(u);
  const e = add(S, u, UPPER);
  return { hand: add(e, norm(f), FORE), elbow: u };
};

export const SIDE = [3.5, 1.15, 1.3];
export const FRONT = [1.3, 1.3, 3.6];
export const QUARTER = [2.5, 1.4, 2.9];

export const SEATED_FEET = { foot: [0.18, 0.086, 0.42], knee: [0, 1, 0.4] };
export const ON_FLOOR = { handFwd: [0, 0, 1], handPalm: [0, -1, 0] };

// Straight body supported on the toes with the chest at height h (push-up, plank).
export function plankBody(h) {
  // On the toes the ankle joint sits about 14 cm above the floor (the ball of the foot is down).
  const a = Math.asin((h - 0.14) / 1.4);
  const d = [0, Math.sin(a), Math.cos(a)];
  const ankle = [0, 0.14, -1.36];
  return {
    pelvis: add(ankle, d, 0.9),
    lean: 90 - (a * 180) / Math.PI,
    headLean: 90 - (a * 180) / Math.PI - 18,
    foot: [0.09, 0.14, -1.36],
    toe: [0, -0.75, 0.66],
    knee: [0, -1, 0],
  };
}

// On hands and knees: hands under the shoulders, knees under the hips.
export const allFours = { pelvis: [0, 0.51, 0], lean: 82, hand: [0.2, 0.04, 0.5], elbow: [0.4, 0, -1], foot: [0.1, 0.07, -0.45], knee: [0, -0.6, 1], toe: [0, -0.3, -1], ...ON_FLOOR };
