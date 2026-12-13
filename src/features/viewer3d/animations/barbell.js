// Barbell batch: bench press, back squat, deadlift, bent-over row, overhead press, pull-up.
// Units are metres, Y is up, the figure faces +Z, side A is +X (the figure's left).
import * as P from '../props.js';
import { L, QUARTER, SIDE, add } from '../pose-kit.js';
import { frontDir, torsoDir } from '../rig.js';

const ARM = 0.555; // straight-arm distance from shoulder to the centre of the palm (a hair under the 0.57 reach)
const BAR = 2.0; // bar length with sleeves

// Smooth 0..1 ramp.
const smooth = (a, b, t) => {
  const x = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return x * x * (3 - 2 * x);
};

// One rack upright: a post with a floor foot, a hook that holds the bar, and a stub to the top brace.
const upright = (x, z, height, hookY, hookZ) => [
  P.tube([x, 0.03, z], [x, height, z], 0.03),
  P.tube([x, 0.03, z - 0.32], [x, 0.03, z + 0.32]),
  P.tube([x, hookY, z], [x, hookY, hookZ], 0.02),
  P.tube([x, hookY - 0.12, z + 0.02], [x, hookY - 0.01, hookZ - 0.02], 0.014),
];

export const BARBELL_ANIMS = {
  // Lying on a flat bench, feet on the floor, bar gripped a little wider than the shoulders.
  // t = 0 bar on the lower chest, elbows about 50 degrees from the body, t = 1 arms straight with the bar over the shoulders.
  barbellBenchPress: {
    cam: QUARTER,
    look: [0, 0.75, -0.1],
    dist: 1.25,
    pose: (t) => {
      const e = smooth(0, 1, t);
      return {
        pelvis: [0, 0.56, 0.25],
        lean: -90,
        headLean: -90,
        foot: [0.24, 0.086, 0.75],
        knee: [0, 1, 0.5],
        hand: [0.3, L(0.7, 1.11, e), L(-0.08, -0.25, e)],
        elbow: L([1, -0.5, 0.7], [0.6, -1, 0], e),
        grip: -1,
        gripR: 0.014,
        curl: 1,
      };
    },
    props: (pts) => [
      ...P.bench([0, 0.56, 0.25], -90, 1.15),
      ...P.bar(pts, BAR, 0.225),
      ...upright(0.5, -0.95, 1.5, 1.0, -0.83),
      ...upright(-0.5, -0.95, 1.5, 1.0, -0.83),
      P.tube([-0.5, 1.5, -0.95], [0.5, 1.5, -0.95], 0.03),
    ],
  },

  // High-bar squat inside a rack. t = 0 thighs parallel, torso leaning about 35 degrees, heels down; t = 1 standing tall.
  // The bar sits across the upper back and follows the shoulder line.
  barbellBackSquat: {
    cam: QUARTER,
    look: [0, 0.85, -0.05],
    dist: 1.25,
    pose: (t) => {
      const pelvis = L([0, 0.5, -0.24], [0, 0.95, 0], t);
      const lean = L(35, 3, t);
      const c = add(pelvis, torsoDir(lean), 0.5);
      // Bar centre: just above the shoulder line and 11 cm behind the spine.
      const bar = add(add(c, frontDir(lean), -0.11), torsoDir(lean), 0.03);
      return {
        pelvis,
        lean,
        headLean: lean * 0.35,
        foot: [0.2, 0.086, 0],
        knee: [0.4, 0, 1],
        toe: [0.3, 0, 1],
        hand: [0.4, bar[1], bar[2]],
        elbow: [0.25, -1, -0.5],
        grip: -1,
        gripR: 0.014,
        curl: 1,
      };
    },
    props: (pts) => [
      ...P.bar(pts, BAR, 0.225),
      ...upright(0.55, -0.45, 1.95, 1.38, -0.28),
      ...upright(-0.55, -0.45, 1.95, 1.38, -0.28),
      P.tube([-0.55, 1.95, -0.45], [0.55, 1.95, -0.45], 0.03),
      // safety bars below the bottom of the squat
      P.tube([0.55, 0.42, -0.45], [0.55, 0.42, 0.3], 0.02),
      P.tube([-0.55, 0.42, -0.45], [-0.55, 0.42, 0.3], 0.02),
    ],
  },

  // Conventional deadlift. t = 0 bar on the floor over the mid-foot, hips back, flat back leaning forward, straight arms;
  // t = 1 standing tall with the bar at the thighs. The bar stays against the legs.
  barbellDeadlift: {
    cam: SIDE,
    look: [0, 0.65, 0.05],
    dist: 1.15,
    pose: (t) => {
      const ey = 1 - (1 - t) ** 1.7; // the hips rise first
      const ez = t ** 1.4;
      const pelvis = [0, L(0.567, 0.95, ey), L(-0.333, 0, ez)];
      const lean = L(64, -2, t ** 1.1);
      const c = add(pelvis, torsoDir(lean), 0.5);
      // The bar rides in front of the knees: it follows a path measured against the leg, then hangs from straight arms.
      const z = 0.115 + 0.085 * Math.sin(Math.PI * Math.min(1, t / 0.6)) ** 2;
      const y = Math.max(0.225, c[1] - Math.sqrt(Math.max(0.01, ARM ** 2 - (z - c[2]) ** 2)));
      return {
        pelvis,
        lean,
        headLean: L(35, 0, t),
        foot: [0.13, 0.086, 0],
        knee: [0.1, 0, 1],
        hand: [0.22, y, z],
        elbow: [0.3, 0, -1],
        grip: -1,
        gripR: 0.014,
        curl: 1,
      };
    },
    props: (pts) => P.bar(pts, BAR, 0.225),
  },

  // Bent-over row: hips back, soft knees, flat back held still at about 55 degrees.
  // t = 0 arms hang straight with the bar below the chest, t = 1 bar pulled to the lower ribs, elbows back.
  barbellRow: {
    cam: SIDE,
    look: [0, 0.8, 0.05],
    dist: 1.15,
    pose: (t) => {
      const pelvis = [0, 0.82, -0.3];
      const lean = 55;
      const c = add(pelvis, torsoDir(lean), 0.5);
      const hang = [0.3, c[1] - 0.545, c[2] + 0.07];
      // Lower ribs: 0.2 up the torso from the hips, then just in front of the body.
      const rib = add(add(pelvis, torsoDir(lean), 0.2), frontDir(lean), 0.13);
      const e = smooth(0, 1, t);
      return {
        pelvis,
        lean,
        headLean: 35,
        foot: [0.13, 0.086, 0],
        knee: [0.1, 0, 1],
        hand: L(hang, [0.3, rib[1], rib[2]], e),
        elbow: L([0.25, 0, -1], [0.35, 0.8, -1], e),
        grip: -1,
        gripR: 0.014,
        curl: 1,
      };
    },
    props: (pts) => P.bar(pts, BAR, 0.225),
  },

  // Standing overhead press. t = 0 bar on the collarbones, forearms vertical, elbows slightly in front;
  // t = 1 arms locked out with the bar directly over the head and shoulders.
  barbellOverheadPress: {
    cam: QUARTER,
    look: [0, 1.4, 0],
    dist: 1.2,
    pose: (t) => {
      const e = smooth(0, 1, t);
      const z = L(0.16, 0, smooth(0.5, 0.9, t)); // the bar rises in front of the face, then settles over the head
      return {
        pelvis: [0, 0.95, 0],
        lean: L(0, -2, e),
        headLean: -20 * Math.sin(Math.PI * Math.min(1, Math.max(0, (t - 0.1) / 0.6))), // the head tips back to let the bar pass
        foot: [0.14, 0.086, 0],
        knee: [0.1, 0, 1],
        hand: [0.28, L(1.45, 1.98, e), z],
        elbow: L([0.15, -1, 0.5], [0.3, -1, 0], e),
        grip: -1,
        gripR: 0.014,
        curl: 1,
      };
    },
    props: (pts) => P.bar(pts, BAR, 0.225),
  },

  // Pull-up from a high bar, overhand grip a little wider than the shoulders. The hands stay fixed on the bar.
  // t = 0 dead hang with straight arms, t = 1 chin over the bar with the elbows pulled down to the sides.
  pullUp: {
    cam: [2.8, 1.5, 3.4],
    look: [0, 1.5, 0],
    dist: 1.3,
    pose: (t) => {
      const e = smooth(0, 1, t);
      const pelvis = [0, L(1.09, 1.53, e), L(0, -0.03, e)];
      const lean = L(0, -4, e);
      return {
        pelvis,
        lean,
        headLean: L(0, -15, e),
        hand: [0.3, 2.15, 0],
        elbow: L([1, -0.3, -0.2], [0.5, -1, -0.1], e),
        grip: -1,
        gripR: 0.018,
        curl: 1,
        // Legs hang straight down with the knees a little bent and the feet behind.
        foot: add(pelvis, [0.11, -0.78, -0.28]),
        knee: [0, 0.3, 1],
        toe: [0, -1, 0.2],
      };
    },
    props: () => [
      P.cyl([-0.68, 2.15, 0], [0.68, 2.15, 0], 0.018, 'chrome'),
      ...[-1, 1].flatMap((sd) => [P.tube([sd * 0.68, 0.03, 0], [sd * 0.68, 2.2, 0], 0.035), P.tube([sd * 0.68, 0.03, -0.6], [sd * 0.68, 0.03, 0.6]), P.tube([sd * 0.68, 0.7, 0], [sd * 0.68, 0.03, -0.5], 0.024)]),
    ],
  },
};
