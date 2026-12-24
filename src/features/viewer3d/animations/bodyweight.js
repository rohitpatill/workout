// Bodyweight exercises that need no equipment (some use a box to stand on or lean on).
// Units are metres, Y is up, the figure faces +Z, side A is +X (the figure's left).
import { torsoDir } from '../rig.js';
import * as P from '../props.js';
import { L, ON_FLOOR, QUARTER, SIDE, add, norm, plankBody, sh } from '../pose-kit.js';

// Where the knee ends up for a hip, an ankle and a knee direction (two equal 0.45 m bones).
// Used to line a raised straight leg up with the working thigh.
function kneeOf(hip, ankle, pole) {
  const d = [ankle[0] - hip[0], ankle[1] - hip[1], ankle[2] - hip[2]];
  const c = Math.hypot(d[0], d[1], d[2]);
  const u = norm(d);
  const a = c / 2;
  const h = Math.sqrt(Math.max(0, 0.45 * 0.45 - a * a));
  const dot = pole[0] * u[0] + pole[1] * u[1] + pole[2] * u[2];
  const perp = norm([pole[0] - u[0] * dot, pole[1] - u[1] * dot, pole[2] - u[2] * dot]);
  return add(add(hip, u, a), perp, h);
}

export const BODYWEIGHT_ANIMS = {
  // Arms reach forward for balance. t = 0 bottom, t = 1 standing.
  bodyweightSquat: {
    cam: QUARTER,
    look: [0, 0.8, 0.1],
    pose: (t) => {
      const pelvis = L([0, 0.5, -0.24], [0, 0.95, 0], t);
      const lean = L(26, 3, t);
      const s = sh(pelvis, lean);
      const hand = add(s, [-0.04, L(0.0, -0.06, t), 0.52]);
      return {
        pelvis,
        lean,
        headLean: lean * 0.3,
        foot: [0.2, 0.086, 0],
        knee: [0.4, 0, 1],
        toe: [0.3, 0, 1],
        hand,
        elbow: [0.4, -1, 0],
        handFwd: [0, 0, 1],
        handPalm: [0, -1, 0],
        curl: 0.25,
      };
    },
    props: () => [],
  },

  // Side A is the front leg and stays put; side B steps back. t = 0 bottom, t = 1 standing.
  reverseLunge: {
    cam: SIDE,
    look: [0, 0.6, -0.15],
    dist: 1.1,
    pose: (t) => {
      const zf = 0.25;
      const pelvis = L([0, 0.6, zf - 0.445], [0, 0.95, zf], t);
      const lean = L(10, 2, t);
      const s = sh(pelvis, lean);
      const back = L([-0.11, 0.2, zf - 0.95], [-0.11, 0.086, zf], t);
      back[1] += 0.08 * Math.sin(Math.PI * t);
      return {
        pelvis,
        lean,
        headLean: 0,
        footA: [0.11, 0.086, zf],
        kneeA: [0.05, 0, 1],
        footB: back,
        kneeB: L([0, -1, 0.2], [0, 0, 1], t),
        toeB: norm(L([0, -0.9, 0.4], [0, 0, 1], t)),
        hand: [0.27, s[1] - 0.54, s[2] + 0.02],
        elbow: [0.2, -1, -0.3],
      };
    },
    props: () => [],
  },

  // Front foot A stays on a 40 cm box; B starts on the floor and ends lifted beside it.
  // t = 0 low, t = 1 standing on the box.
  stepUp: {
    cam: SIDE,
    look: [0, 1.0, 0.4],
    dist: 1.35,
    pose: (t) => {
      const pelvis = L([0, 0.93, 0.25], [0.04, 1.35, 0.5], t);
      const lean = L(14, 3, t);
      const s = sh(pelvis, lean);
      const p0 = [-0.11, 0.086, 0.05];
      const p1 = [-0.11, 0.62, 0.05];
      const p2 = [-0.11, 0.78, 0.65];
      const free = t < 0.5 ? L(p0, p1, t / 0.5) : L(p1, p2, (t - 0.5) / 0.5);
      return {
        pelvis,
        lean,
        headLean: 0,
        footA: [0.11, 0.486, 0.5],
        kneeA: [0.05, 0.2, 1],
        footB: free,
        kneeB: [0, 0.2, 1],
        toeB: norm(L([0, 0, 1], [0, -0.8, 1], Math.min(1, t * 2))),
        hand: [0.27, s[1] - 0.54, s[2] + 0.02],
        elbow: [0.2, -1, -0.3],
      };
    },
    props: () => [P.rbox([0, 0.2, 0.5], [0.6, 0.4, 0.4], 0, 'rubber')],
  },

  // Hands on the top of a 44 cm box, body straight on the toes. t = 0 chest near the box, t = 1 arms straight.
  inclinePushUp: {
    cam: SIDE,
    look: [0, 0.55, -0.55],
    dist: 1.15,
    pose: (t) => ({
      ...plankBody(L(0.68, 0.98, t)),
      hand: [0.3, 0.46, -0.17],
      elbow: [0.6, 0.2, -1],
      ...ON_FLOOR,
      curl: 0.2,
    }),
    props: () => [P.rbox([0, 0.22, -0.07], [0.8, 0.44, 0.4], 0, 'rubber')],
  },

  // Hips high in an inverted V, hands and toes on the floor. t = 0 head low, t = 1 arms straight.
  pikePushUp: {
    cam: SIDE,
    look: [0, 0.5, -0.15],
    dist: 1.15,
    pose: (t) => {
      const pelvis = L([0, 0.86, -0.14], [0, 0.87, -0.2], t);
      const lean = L(145, 130, t);
      return {
        pelvis,
        lean,
        headLean: lean + 8,
        hand: [0.3, 0.03, 0.24],
        elbow: [0.7, 0.3, -1],
        ...ON_FLOOR,
        foot: [0.09, 0.17, -0.68],
        toe: [0, -1, 0.35],
        knee: [0, 0.2, 1],
      };
    },
    props: () => [],
  },

  // Hands on a 44 cm box behind the body, legs out front with heels down.
  // t = 0 hips low, t = 1 arms straight.
  benchDip: {
    cam: SIDE,
    look: [0, 0.55, 0.25],
    dist: 1.2,
    pose: (t) => ({
      pelvis: L([0, 0.315, -0.05], [0, 0.515, 0.04], t),
      lean: L(-14, -25, t),
      headLean: -5,
      hand: [0.2, 0.46, -0.22],
      elbow: [0.15, 0.1, -1],
      ...ON_FLOOR,
      curl: 0.3,
      foot: [0.11, 0.086, 0.76],
      knee: [0, 1, 0.1],
      toe: [0, 0.4, 1],
    }),
    props: () => [P.rbox([0, 0.22, -0.35], [0.6, 0.44, 0.4], 0, 'rubber')],
  },

  // Face down on the floor. t = 0 arms reach forward, t = 1 the W: elbows back and down, shoulder blades squeezed.
  proneWRaise: {
    cam: SIDE,
    look: [0, 0.2, -0.2],
    dist: 1.2,
    pose: (t) => {
      const pelvis = [0, 0.12, -0.3];
      const lean = L(84, 74, t);
      const s = sh(pelvis, lean);
      const reach = L(add(s, [-0.02, -0.14, 0.555]), add(s, [0.32, 0.08, -0.03]), t);
      const ay = 0.1;
      return {
        pelvis,
        lean,
        headLean: lean,
        hand: [reach[0], Math.max(0.06, reach[1]), reach[2]],
        elbow: [0.2, -0.3, -1],
        grip: 0,
        curl: 0.3,
        foot: [0.1, ay, pelvis[2] - 0.895],
        knee: [0, 1, 0],
        toe: [0, -0.6, -1],
      };
    },
    props: () => [],
  },

  // Face down, arms overhead; chest and legs lift a little together. t = 0 flat, t = 1 lifted.
  superman: {
    cam: SIDE,
    look: [0, 0.2, -0.3],
    dist: 1.25,
    pose: (t) => {
      const pelvis = [0, 0.12, -0.35];
      const lean = L(90, 78, t);
      const s = sh(pelvis, lean);
      const ay = L(0.1, 0.3, t);
      return {
        pelvis,
        lean,
        headLean: lean,
        // Arms reach straight ahead, as the lift is done; any slack bends them outward,
        // not up.
        hand: [0.2, L(0.06, 0.3, t), s[2] + 0.57],
        elbow: [1, 0.15, 0],
        ...ON_FLOOR,
        curl: 0.2,
        foot: [0.1, ay, pelvis[2] - Math.sqrt(0.895 * 0.895 - (ay - 0.12) * (ay - 0.12))],
        knee: [0, 1, 0],
        toe: [0, -0.6, -1],
      };
    },
    props: () => [],
  },

  // Like the glute bridge, with side B's leg held straight, level with the working thigh.
  // t = 0 hips down, t = 1 hips up.
  singleLegGluteBridge: {
    cam: SIDE,
    look: [0, 0.35, 0.1],
    pose: (t) => {
      const lean = L(-90, -127, t);
      const pelvis = add([0, 0.12, -0.5], torsoDir(lean), -0.5);
      const footA = [0.15, 0.086, 0.45];
      const hipA = [0.11, pelvis[1], pelvis[2]];
      const knee = kneeOf(hipA, footA, [0, 1, 0]);
      const dir = norm([0, knee[1] - hipA[1], knee[2] - hipA[2]]);
      const footB = add([-0.11, pelvis[1], pelvis[2]], dir, 0.87);
      return {
        pelvis,
        lean,
        headLean: -90,
        footA,
        kneeA: [0, 1, 0],
        footB,
        kneeB: [0, 1, 0.2],
        toeB: norm(add(dir, [0, 1, 0], 0.8)),
        hand: [0.3, 0.04, 0.0],
        elbow: [1, 0, 0],
        ...ON_FLOOR,
      };
    },
    props: () => [],
  },
};
