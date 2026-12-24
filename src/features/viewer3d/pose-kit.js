// Shared building blocks for writing animations (see docs/authoring-exercises.md).
// Units are metres, Y is up, the figure faces +Z, side A is +X (the figure's left).
import { chestOf } from './rig.js';
import { db } from './props.js';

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
// How a hand takes a fixed bar or handle: the way the thumb side points along it. The hand
// lines itself up and stays as straight on the forearm as it can (see human.js, thumbTo).
export const OVERHAND = { thumbTo: [-1, 0, 0], curl: 1 }; // across the body, thumbs toward each other
export const UNDERHAND = { thumbTo: [1, 0, 0], curl: 1 }; // palms up / toward the body, thumbs out

// One dumbbell held in both hands by its top head: the palms cup the sides and underside of
// the head with the fingers up along it, and the rest of the dumbbell hangs between the
// forearms. tilt (radians) leans the dumbbell and the hands back together, so the grip
// never slides; turn lays the fingers further back along the head, which keeps the wrists
// straight when the forearms come from the front. Use hand.x = CUP_X, and cupDb().
export const CUP_X = 0.078;
const back = ([x, y, z], a) => [x, y * Math.cos(a) + z * Math.sin(a), -y * Math.sin(a) + z * Math.cos(a)];
export const cupHands = (tilt = 0, turn = 0) => ({ hold: 'cup', handFwd: back([0.22, 0.93, 0.22], tilt + turn), handPalm: back([-0.93, 0.3, 0], tilt + turn) });
export const cupDb = (pts, tilt = 0) => {
  const axis = back([0, 1, 0], tilt);
  const m = [(pts.haA.x + pts.haB.x) / 2, (pts.haA.y + pts.haB.y) / 2, (pts.haA.z + pts.haB.z) / 2];
  return db(add(m, axis, -0.085), axis);
};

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
