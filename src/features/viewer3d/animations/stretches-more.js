// More stretches, set up like stretches.js: t = 0 is a relaxed start, t = 1 the held stretch.
// Several bend or turn the trunk (side, twist, headSide; see docs/authoring-exercises.md).
import * as P from '../props.js';
import { FRONT, L, ON_FLOOR, QUARTER, SIDE, add, allFours, rad } from '../pose-kit.js';
import { solve } from '../rig.js';

// Smooth 0 -> 1 ramp between t = a and t = b.
const ease = (a, b, x) => {
  const u = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return u * u * (3 - 2 * u);
};
/** Both shoulders of a trunk that leans, bends or turns, as [A, B]. */
const shoulders = (trunk) => {
  const p = solve(trunk);
  return [p.shA.toArray(), p.shB.toArray()];
};
// Pull a hand target back inside the arm's reach, so the hand follows as far as it can.
const reach = (S, p, max = 0.55) => {
  const d = [p[0] - S[0], p[1] - S[1], p[2] - S[2]];
  const len = Math.hypot(...d);
  return len <= max ? p : add(S, d, max / len);
};
const RELAXED_A = [0.27, 0.92, 0.03];
const RELAXED_B = [-0.27, 0.92, 0.03];
const STAND = { foot: [0.12, 0.086, 0] };

export const MORE_STRETCH_ANIMS = {
  // Sitting with the soles of the feet together; the knees sink and the chest comes forward.
  butterflyStretch: {
    cam: [1.5, 1.2, 3.1],
    look: [0, 0.36, 0.12],
    dist: 0.95,
    pose: (t) => ({
      pelvis: [0, 0.12, 0],
      lean: L(8, 26, t),
      headLean: L(2, 14, t),
      foot: [0.045, 0.075, 0.36],
      knee: L([1, 0.75, 0], [1, 0.32, 0.05], t),
      toe: [0.12, 0, 1],
      hand: L([0.1, 0.165, 0.4], [0.1, 0.155, 0.41], t),
      elbow: [1, -0.1, -0.3],
      handFwd: [-0.45, -0.55, 0.5],
      handPalm: [-0.8, -0.3, -0.5],
      curl: 0.45,
    }),
    props: () => [],
  },

  // Feet wide, hinging at the hips until the hands reach the floor.
  wideLegFold: {
    cam: [2.2, 1.2, 3.1],
    look: [0, 0.82, 0.05],
    dist: 1.25,
    pose: (t) => {
      const pelvis = [0, 0.85, L(0, -0.12, t)];
      const lean = L(0, 122, t);
      const [S] = shoulders({ pelvis, lean });
      const s = ease(0.1, 0.8, t);
      return {
        pelvis,
        lean,
        headLean: L(0, 150, t),
        foot: [0.55, 0.086, 0],
        toe: [0.12, 0, 1],
        knee: [0.3, 0, 1],
        hand: reach(S, L([0.27, 0.83, 0.05], [0.24, 0.03, 0.26], s)),
        elbow: [0.6, 0, -0.6],
        handFwd: L([0, -1, 0.1], [0, -0.05, 1], s),
        handPalm: L([-1, 0, 0], [0, -1, -0.05], s),
        curl: 0.15,
      };
    },
    props: () => [],
  },

  // On the forearms with the knees wide; the hips ease back toward the heels.
  frogStretch: {
    cam: [2.4, 1.5, 2.6],
    look: [0, 0.25, 0.1],
    dist: 1.05,
    pose: (t) => {
      const pelvis = L([0, 0.37, 0.08], [0, 0.29, -0.1], t);
      const lean = L(97, 90, t);
      const [S] = shoulders({ pelvis, lean });
      return {
        pelvis,
        lean,
        headLean: L(80, 84, t),
        foot: [0.46, 0.07, -0.42],
        knee: [0.2, -0.13, 0.22],
        toe: [0.75, -0.1, -0.65],
        hand: [0.17, 0.04, S[2] + 0.27],
        elbow: [0.25, -1, 0],
        ...ON_FLOOR,
      };
    },
    props: () => [],
  },

  // Front shin across the floor, back leg long; from propped on the hands down over the shin.
  pigeonStretch: {
    cam: [2.3, 1.6, 2.7],
    look: [0, 0.2, 0.0],
    dist: 1.1,
    pose: (t) => {
      const pelvis = [0, 0.17, 0];
      const lean = L(52, 75, t);
      const [S] = shoulders({ pelvis, lean });
      return {
        pelvis,
        lean,
        headLean: L(30, 74, t),
        footA: [-0.14, 0.07, 0.24],
        kneeA: [1, -0.15, 0.75],
        toeA: [-0.95, -0.05, 0.25],
        footB: [-0.12, 0.07, -0.88],
        kneeB: [0, -1, 0],
        toeB: [0, -0.4, -1],
        hand: reach(S, L([0.26, 0.03, 0.62], [0.26, 0.03, 0.88], t), 0.56),
        elbow: [0.5, 0.5, -0.6],
        ...ON_FLOOR,
        handFwd: [-0.12, 0, 1],
      };
    },
    props: () => [],
  },

  // Half-kneeling lunge; one hand stays down while the chest turns and the other arm lifts.
  lungeTwist: {
    anatomyOk: ['hip-flex'], // a person rounds the lower back a little here; this trunk only leans
    cam: [3.0, 1.3, 2.2],
    look: [0, 0.6, 0.25],
    dist: 1.15,
    pose: (t) => {
      const pelvis = [0, 0.417, 0.286];
      const turn = ease(0, 1, t);
      const trunk = { pelvis, lean: L(68, 57, turn), twist: L(0, 46, turn) };
      const [A] = shoulders(trunk);
      const up = L([0.27, 0.05, 0.76], [A[0] + 0.12, A[1] + 0.55, A[2] - 0.02], ease(0.05, 0.95, t));
      // The arm sweeps out to the side on its way up instead of passing through the leg.
      up[0] += 0.3 * Math.sin(Math.PI * turn);
      return {
        ...trunk,
        headLean: 50,
        headTurn: L(0, 25, turn),
        footA: [0.13, 0.086, 0.72],
        kneeA: [0.15, 1, 0],
        footB: [-0.1, 0.07, -0.44],
        kneeB: [0, -0.6, 1],
        toeB: [0, -0.3, -1],
        handA: reach(A, up, 0.56),
        elbowA: L([0.6, 0.2, -0.6], [0.3, 0, -1], turn),
        handFwdA: L([0, 0, 1], [0.1, 1, 0], turn),
        handPalmA: L([0, -1, 0], [0.4, 0, 1], turn),
        handB: [-0.17, 0.04, 0.74],
        elbowB: [-0.5, 0.1, -1],
        handFwdB: [0, 0, 1],
        handPalmB: [0, -1, 0],
        curl: 0.12,
      };
    },
    props: () => [],
  },

  // From standing down into a full squat; the elbows ease the knees apart.
  deepSquatHold: {
    anatomyOk: ['hip-flex'], // in a full squat the lower back rounds a little; this trunk only leans
    cam: QUARTER,
    look: [0, 0.85, 0],
    dist: 1.15,
    pose: (t) => {
      const s = ease(0, 1, t);
      const pelvis = [0, L(0.92, 0.25, s), L(0, -0.2, s) - 0.1 * Math.sin(Math.PI * s)];
      const lean = L(2, 24, s) + 14 * Math.sin(Math.PI * s);
      const [S] = shoulders({ pelvis, lean });
      return {
        pelvis,
        lean,
        headLean: lean * 0.25,
        foot: [0.24, 0.086, 0],
        toe: [0.45, 0, 1],
        knee: [0.75, 0, 1],
        hand: [0.022, S[1] - 0.16, S[2] + 0.28],
        elbow: [0.55, -1, 0],
        handFwd: [0, 1, 0.25],
        handPalm: [-1, 0, 0],
        curl: 0.02,
      };
    },
    props: () => [],
  },

  // Sitting with straight legs; the body hinges forward and the hands slide down the shins.
  seatedForwardFold: {
    cam: SIDE,
    look: [0, 0.35, 0.3],
    dist: 1.05,
    pose: (t) => {
      const pelvis = [0, 0.12, 0];
      const lean = L(4, 46, t);
      const [S] = shoulders({ pelvis, lean });
      return {
        pelvis,
        lean,
        headLean: L(0, 40, t),
        foot: [0.1, 0.1, 0.892],
        knee: [0, 1, 0],
        toe: [0, 1, 0.12],
        hand: reach(S, L([0.13, 0.225, 0.32], [0.12, 0.175, 0.8], t)),
        elbow: [0.7, 0.2, -0.5],
        handFwd: [-0.1, -0.12, 1],
        handPalm: [-0.15, -1, -0.12],
        curl: 0.3,
      };
    },
    props: () => [],
  },

  // On the back with the arms out; the bent leg and the hips roll across, the shoulders stay.
  lyingTwist: {
    cam: [2.2, 2.5, 2.2],
    look: [0.05, 0.1, -0.05],
    dist: 1.0,
    pose: (t) => {
      // The hips roll toward side A by turning the whole figure; the chest turns back by as
      // much, which leaves the shoulders flat on the floor.
      const roll = L(0, 46, ease(0, 1, t));
      const c = Math.cos(rad(roll));
      const s = Math.sin(rad(roll));
      const y0 = L(0.12, 0.145, t); // height of the hips' centre
      // A point given in the room, in the rolled figure's own frame.
      const local = ([x, y, z]) => [x * c - (y - y0) * s, x * s + (y - y0) * c, z];
      const dir = ([x, y, z]) => [x * c - y * s, x * s + y * c, z];
      const trunk = { pelvis: [0, 0, 0], lean: -90, twist: -roll };
      const lift = ease(0, 0.45, t);
      return {
        gRot: [0, 0, -roll],
        gPos: [0, y0, 0],
        ...trunk,
        headLean: -90,
        headTurn: L(0, -40, t),
        footA: local([0.12, 0.08, 0.885]),
        kneeA: dir([0.2, 1, 0]),
        toeA: dir([0.2, 1, 0.3]),
        footB: local(L(L([-0.12, 0.09, 0.88], [-0.05, 0.42, 0.42], lift), [0.32, 0.17, 0.4], ease(0.35, 1, t))),
        kneeB: dir(L([0, 1, 0], [0.5, 0.35, -0.9], ease(0.3, 1, t))),
        toeB: dir(L([0, 1, 0.3], [0.5, -0.1, 0.8], ease(0.3, 1, t))),
        handA: local([0.74, 0.04, -0.42]),
        handB: local([-0.74, 0.04, -0.42]),
        elbowA: dir([0, -0.3, 1]),
        elbowB: dir([0, -0.3, 1]),
        handFwdA: dir([1, 0, 0.05]),
        handPalmA: dir([0, 1, 0]),
        handFwdB: dir([-1, 0, 0.05]),
        handPalmB: dir([0, 1, 0]),
        curl: 0.25,
      };
    },
    props: () => [],
  },

  // On all fours; one arm slides under the body until that shoulder rests on the floor.
  threadTheNeedle: {
    cam: [2.6, 1.3, 2.6],
    look: [0, 0.3, 0.2],
    dist: 1.05,
    pose: (t) => {
      const s = ease(0, 1, t);
      const pelvis = [0, L(0.51, 0.5, s), L(0, -0.04, s)];
      const trunk = { pelvis, lean: L(82, 124, s), twist: L(0, -44, s) };
      const [A] = shoulders(trunk);
      return {
        ...allFours,
        ...trunk,
        headLean: L(72, 118, s),
        headTurn: L(0, -15, s),
        handA: L([0.2, 0.04, 0.5], reach(A, [-0.5, 0.05, A[2] + 0.06]), s),
        elbowA: L([0.4, 0, -1], [0, -0.2, 1], s),
        handFwdA: L([0, 0, 1], [-1, 0, 0.1], ease(0, 0.65, t)),
        handPalmA: L([0, -1, 0.05], [0, 0.6, 0.8], ease(0.4, 1, t)),
        handB: L([-0.2, 0.04, 0.5], [-0.24, 0.04, 0.62], s),
        elbowB: L([-0.4, 0, -1], [-0.8, 0.8, -0.5], s),
        handFwdB: L([0, 0, 1], [0.35, 0, 1], s),
        handPalmB: [0, -1, 0],
        curl: 0.12,
      };
    },
    props: () => [],
  },

  // Standing; one arm reaches up and over while the other hand rests on the hip.
  sideBendStretch: {
    cam: [0.7, 1.35, 3.8],
    look: [0, 1.06, 0],
    dist: 1.16,
    pose: (t) => {
      const s = ease(0, 1, t);
      const trunk = { pelvis: [L(0, 0.05, s), 0.94, 0], side: L(0, -30, s) };
      const [A, B] = shoulders(trunk);
      // The arm swings out and up beside the ear, then follows the bend.
      const a = rad(L(-80, 112, ease(0, 0.95, t)));
      return {
        ...trunk,
        headSide: L(0, 6, s),
        foot: [0.17, 0.086, 0],
        handA: add(A, [Math.cos(a), Math.sin(a), 0.04], 0.55),
        elbowA: [0.6, 0, -0.4],
        curlA: 0.15,
        handB: L(RELAXED_B, [B[0] + 0.05, 0.99, 0.07], ease(0, 0.5, t)),
        elbowB: L([-0.3, -0.2, -1], [-1, 0, -0.35], ease(0, 0.5, t)),
        curlB: 0.3,
      };
    },
    props: () => [],
  },

  // One hand down behind the neck, the other gently drawing that elbow in.
  overheadTricepsStretch: {
    cam: FRONT,
    look: [0, 1.1, 0],
    dist: 1.02,
    pose: (t) => {
      const lift = ease(0, 0.5, t);
      const fold = ease(0.4, 0.8, t);
      const hold = ease(0.4, 0.95, t);
      const high = [0.27, 1.98, 0.02];
      return {
        ...STAND,
        headLean: L(0, 6, hold),
        handA: L(add(L(RELAXED_A, high, lift), [0.3 * Math.sin(Math.PI * lift), 0, 0.12 * Math.sin(Math.PI * lift)]), [0.06, 1.5, -0.13], fold),
        elbowA: L(L([0.3, -0.2, -1], [0.5, 0, 1], lift), [0.1, 1, 0.12], fold),
        curlA: 0.2,
        handB: add(L(RELAXED_B, [0.1, 1.76, 0.02], hold), [-0.18 * Math.sin(Math.PI * hold), 0, 0.2 * Math.sin(Math.PI * hold)]),
        elbowB: L([-0.3, -0.2, -1], [-1, 0.4, 0.1], hold),
        curlB: L(0.3, 0.55, hold),
      };
    },
    props: () => [],
  },

  // Forearms on the two sides of a doorway; a small step takes the chest through it.
  doorwayChestStretch: {
    cam: [2.3, 1.7, -3.0],
    look: [0, 1.05, 0.1],
    dist: 1.1,
    pose: (t) => ({
      pelvis: [0, 0.93, L(-0.1, 0.06, t)],
      lean: L(0, 3, t),
      footA: [0.1, 0.086, 0.26],
      footB: [-0.1, 0.086, -0.32],
      kneeA: [0.1, 0, 1],
      kneeB: [-0.1, 0, 1],
      hand: [0.5, 1.7, 0.02],
      elbow: [1, -0.55, -0.35],
      handFwd: [0, 1, 0],
      handPalm: [0, 0, 1],
      curl: 0.05,
    }),
    // The door frame: the forearms rest on its near face.
    props: () => [
      P.box([0.6, 1.02, 0.1], [0.24, 2.04, 0.1], 0, 'metal'),
      P.box([-0.6, 1.02, 0.1], [0.24, 2.04, 0.1], 0, 'metal'),
      P.box([0, 2.1, 0.1], [1.44, 0.12, 0.1], 0, 'metal'),
    ],
  },

  // One arm straight ahead with the palm facing away; the other hand draws the fingers back.
  wristStretch: {
    cam: [2.5, 1.55, 2.3],
    look: [0, 1.15, 0.15],
    dist: 0.95,
    pose: (t) => {
      const raise = ease(0, 0.6, t);
      const pull = ease(0.4, 1, t);
      const at = [-0.05, 1.33, 0.38];
      // The fingers point on from the forearm, then turn up as they are drawn back.
      const a = rad(L(20, 88, pull));
      const up = [-0.35 * Math.cos(a), Math.sin(a), 0.94 * Math.cos(a)];
      const palm = [-0.35 * Math.sin(a), -Math.cos(a), 0.94 * Math.sin(a)];
      // The other hand lies flat over the fingers, palm to palm.
      const on = add(add(at, up, 0.1), palm, L(0.11, 0.045, ease(0.6, 0.95, t)));
      return {
        ...STAND,
        handA: L(RELAXED_A, at, raise),
        elbowA: L([0.3, -0.2, -1], [0.6, -1, 0], raise),
        handFwdA: L([0, -1, 0.15], up, raise),
        handPalmA: L([-1, 0, 0], palm, raise),
        curlA: L(0.3, 0.03, raise),
        handB: L(RELAXED_B, reach([-0.2, 1.45, 0], [on[0] - 0.05, on[1] - 0.01, on[2]], 0.555), ease(0.05, 0.75, t)),
        elbowB: L([-0.3, -0.2, -1], [-1, -0.6, 0], raise),
        handFwdB: L([0, -1, 0.15], [1, 0.25, 0], raise),
        handPalmB: L(L([1, 0, 0], [0, 0, -1], raise), palm.map((x) => -x), pull),
        curlB: L(0.3, 0.02, raise),
      };
    },
    props: () => [],
  },

  // The hand already rests over the head; the ear then sinks toward the shoulder.
  neckSideStretch: {
    cam: [0.9, 1.6, 3.2],
    look: [0, 1.35, 0],
    dist: 0.8,
    pose: (t) => {
      const tilt = L(0, -32, t);
      // On the far side of the crown, moving with the head.
      const a = rad(-tilt);
      const up = [-Math.sin(a), Math.cos(a), 0]; // along the head
      const far = [Math.cos(a), Math.sin(a), 0]; // toward its far side
      const on = add(add(add([0, 1.52, 0.02], up, 0.29), far, 0.045), [0, 0, 1], 0.01);
      const over = add(far.map((x) => x * 0.88), up, -0.47);
      const onto = add(up.map((x) => x * -0.88), far, -0.47);
      return {
        ...STAND,
        headSide: tilt,
        handA: RELAXED_A,
        curlA: 0.3,
        handB: on,
        elbowB: [-1, 0.25, 0.1],
        handFwdB: over,
        handPalmB: onto,
        curlB: 0.3,
      };
    },
    props: () => [],
  },
};
