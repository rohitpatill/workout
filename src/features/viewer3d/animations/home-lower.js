// Home lower-body batch: wall sit, floor glute and hamstring work, a bodyweight hinge, cardio on the spot and an exercise bike.
// Units are metres, Y is up, the figure faces +Z, side A is +X (the figure's left).
import { torsoDir, frontDir, chestOf } from '../rig.js';
import * as P from '../props.js';
import { FRONT, L, ON_FLOOR, OVERHAND, SIDE, add, norm, rad, sh } from '../pose-kit.js';

const TAU = Math.PI * 2;
const UPPER = 0.3; // real limb lengths of the rig
const FORE = 0.27;
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const smooth = (x) => x * x * (3 - 2 * x);

// Arm from an upper-arm direction and a forearm direction, using the rig's own lengths.
const fk = (S, u, f) => {
  u = norm(u);
  return { hand: add(add(S, u, UPPER), norm(f), FORE), elbow: u };
};

// Glute-bridge geometry: the shoulder line stays on the floor at z = -0.5 while the hips rise.
const SHOULDER_LINE = [0, 0.12, -0.5];
const bridgePelvis = (lean) => add(SHOULDER_LINE, torsoDir(lean), -0.5);

export const HOME_LOWER_ANIMS = {
  // Back against a wall, thighs level, shins vertical. t = 0 sliding down from higher, t = 1 thighs parallel.
  wallSit: {
    cam: SIDE,
    look: [0, 0.65, 0.1],
    dist: 1.1,
    hold: true,
    pose: (t) => {
      const pelvis = [0, L(0.72, 0.54, t), 0];
      const hand = [0.15, pelvis[1] + 0.1, 0.25]; // hands rest on the thighs
      return {
        pelvis,
        lean: 0,
        headLean: 0,
        foot: [0.11, 0.086, 0.45],
        knee: [0.05, 0, 1],
        hand,
        elbow: [0.3, -0.2, -1],
        curl: 0.3,
        ...ON_FLOOR,
      };
    },
    props: () => [P.rbox([0, 1.0, -0.15], [1.4, 2.0, 0.06], 0, 'frame', 0.01)],
  },

  // Bridge on the floor; the heels walk away in small steps until the legs are nearly straight, hips still just off the floor.
  // t = 0 bridge with knees bent, t = 1 legs long.
  hamstringWalkout: {
    cam: SIDE,
    look: [0, 0.3, 0.2],
    dist: 1.15,
    pose: (t) => {
      const lean = L(-127, -115, t);
      const pelvis = bridgePelvis(lean);
      // Three small alternating steps: A moves in the first half of each step, B in the second.
      const n = 3;
      const v = t * n;
      const k = Math.min(Math.floor(v), n - 1);
      const f = v - k;
      const fa = clamp01(f * 2);
      const fb = clamp01(f * 2 - 1);
      const sA = (k + smooth(fa)) / n;
      const sB = (k + smooth(fb)) / n;
      const toe = norm([0, 0.5 * t, 1]);
      return {
        pelvis,
        lean,
        headLean: -90,
        footA: [0.15, 0.09 + 0.03 * Math.sin(Math.PI * fa), L(0.45, 0.78, sA)],
        footB: [-0.15, 0.09 + 0.03 * Math.sin(Math.PI * fb), L(0.45, 0.78, sB)],
        knee: [0, 1, 0],
        toe,
        hand: [0.3, 0.04, 0.0],
        elbow: [1, 0, 0],
        ...ON_FLOOR,
      };
    },
    props: () => [],
  },

  // Bodyweight hinge: hands behind the head, hips back, flat back. t = 0 hinged forward, t = 1 standing tall.
  goodMorning: {
    cam: SIDE,
    look: [0, 0.9, 0],
    dist: 1.05,
    pose: (t) => {
      const pelvis = L([0, 0.9, -0.26], [0, 0.95, 0], t);
      const lean = L(65, 3, t);
      const headLean = lean * 0.8;
      const c = chestOf(pelvis, lean);
      const head = add(c, torsoDir(headLean), 0.2);
      const hand = add(add(head, frontDir(lean), -0.1), [0.11, 0, 0]);
      return {
        pelvis,
        lean,
        headLean,
        foot: [0.12, 0.086, 0],
        knee: [0.1, 0, 1],
        hand,
        elbow: [1, 0.1, -0.2],
        curl: 0.3,
      };
    },
    props: () => [],
  },

  // Lying on the B side, built standing then tipped over (B down, A on top, head toward -X, seen from the front).
  // t = 0 legs together, t = 1 top leg raised about 38 degrees with the toes forward.
  sideLyingLegRaise: {
    cam: [0.6, 1.5, 3.4],
    look: [0, 0.35, 0],
    dist: 1.15,
    pose: (t) => {
      const hipA = [0.11, 0.95, 0];
      const a = rad(L(-6, 38, t));
      const footA = add(hipA, [Math.sin(a), -Math.cos(a), -0.06 * t], 0.88);
      return {
        gRot: [0, 0, 90],
        gPos: [0.9, 0.25, 0],
        pelvis: [0, 0.95, 0],
        lean: 0,
        headLean: 0,
        footA,
        kneeA: [0, 0, 1],
        toeA: [0, 0, 1],
        footB: [-0.1, 0.2, -0.2],
        kneeB: [0, 0, 1],
        toeB: [0, -0.25, 1],
        // The lower arm reaches overhead under the head; the top hand rests on the floor in front of the chest.
        handB: [-0.08, 1.88, 0.02],
        elbowB: [0.2, 0, 1],
        curlB: 0.3,
        handA: [-0.2, 1.3, 0.3],
        elbowA: [1, 0, -0.5],
        handFwdA: [0, 0, 1],
        handPalmA: [-1, 0, 0],
        curlA: 0.3,
      };
    },
    props: () => [],
  },

  // All fours; the knee stays bent 90 degrees as the thigh swings back to level with the back. Side A kicks.
  // t = 0 knee down, t = 1 thigh level and the sole facing up and back.
  donkeyKick: {
    cam: SIDE,
    look: [0, 0.5, -0.05],
    dist: 1.15,
    pose: (t) => {
      const th = rad(L(0, 82, t)); // thigh angle back from hanging straight down
      const hip = [0.11, 0.51, 0];
      const thigh = [0, -Math.cos(th), -Math.sin(th)];
      const shin = [0, Math.sin(th), -Math.cos(th)];
      const kneePt = add(hip, thigh, 0.45);
      const ankle = add(kneePt, shin, 0.45);
      return {
        pelvis: [0, 0.51, 0],
        lean: 82,
        headLean: 78,
        hand: [0.2, 0.04, 0.5],
        elbow: [0.4, 0, -1],
        ...ON_FLOOR,
        footA: [0.1, ankle[1] + 0.005, ankle[2]],
        kneeA: [0, -(Math.cos(th) + Math.sin(th)), Math.cos(th) - Math.sin(th)],
        toeA: norm([0, L(-0.3, 0, t), -1]),
        footB: [-0.1, 0.07, -0.45],
        kneeB: [0, -0.6, 1],
        toeB: [0, -0.3, -1],
      };
    },
    props: () => [],
  },

  // Glute bridge with one dumbbell across the hips, held with both hands. t = 0 hips down, t = 1 hips up.
  dbGluteBridge: {
    cam: SIDE,
    look: [0, 0.35, 0.1],
    pose: (t) => {
      const lean = L(-90, -127, t);
      const pelvis = bridgePelvis(lean);
      const c = add(pelvis, frontDir(lean), 0.17); // the dumbbell rests on the front of the hips
      return {
        pelvis,
        lean,
        headLean: -90,
        foot: [0.15, 0.086, 0.45],
        knee: [0, 1, 0],
        // A hand over the outside of each head keeps the dumbbell from rolling.
        hand: [0.168, c[1], c[2]],
        elbow: [1, -0.3, 0],
        handFwd: norm(add(frontDir(lean), torsoDir(lean), -0.7)),
        handPalm: [-1, 0, 0],
        hold: 'cup',
      };
    },
    props: (pts) => P.db(P.midpoint(pts.haA, pts.haB), [1, 0, 0]),
  },

  // Marching on the spot: knees to hip height, opposite arm swings, one foot always down. A knee up at t = 0.25.
  marchInPlace: {
    cam: SIDE,
    look: [0, 0.95, 0.1],
    dist: 1.1,
    loop: 0.9,
    pose: (t) => {
      const p = TAU * t;
      const pelvis = [0, 0.945 + 0.006 * Math.cos(2 * p), 0];
      const lean = 3;
      const S = sh(pelvis, lean);
      const swing = (ph) => Math.max(0, Math.sin(ph));
      const eA = swing(p);
      const eB = swing(p + Math.PI);
      const leg = (e) => [0.1, 0.086 + 0.41 * e, -0.04 * (1 - e) + 0.4 * e];
      const arm = (sd, alpha) =>
        fk([sd * 0.2, S[1], S[2]], [0.08 * sd, -Math.cos(alpha), Math.sin(alpha)], [-0.1 * sd, Math.sin(alpha), Math.cos(alpha)]);
      const swingAng = rad(38) * Math.sin(p);
      const aA = arm(1, -swingAng);
      const aB = arm(-1, swingAng);
      return {
        pelvis,
        lean,
        headLean: 0,
        footA: leg(eA),
        footB: [-0.1, ...leg(eB).slice(1)],
        kneeA: [0.05, 0.5, 1],
        kneeB: [-0.05, 0.5, 1],
        toeA: [0, -0.5 * eA, 1],
        toeB: [0, -0.5 * eB, 1],
        handA: aA.hand,
        elbowA: aA.elbow,
        handB: aB.hand,
        elbowB: aB.elbow,
        curl: 0.6,
      };
    },
    props: () => [],
  },

  // Boxing stance, side A foot forward. Jab with A then cross with B, small weight shift, feet planted. Jab at t = 0.25.
  shadowBoxing: {
    cam: SIDE,
    look: [0, 0.95, 0.15],
    dist: 1.1,
    loop: 1.2,
    pose: (t) => {
      const bump = (x) => Math.sin(Math.PI * x) ** 2;
      const eA = t < 0.5 ? bump(t * 2) : 0;
      const eB = t >= 0.5 ? bump((t - 0.5) * 2) : 0;
      const pelvis = [0, 0.88, 0.03 * eA + 0.05 * eB];
      const lean = 6 + 4 * eA + 6 * eB;
      const c = chestOf(pelvis, lean);
      const guardA = [0.11, c[1] + 0.07, c[2] + 0.22];
      const guardB = [0.11, c[1] + 0.05, c[2] + 0.2];
      const punchA = [0.12, c[1] - 0.02, c[2] + 0.55];
      const punchB = [0.12, c[1] - 0.02, c[2] + 0.55];
      const hA = L(guardA, punchA, eA);
      const hB = L(guardB, punchB, eB);
      return {
        pelvis,
        lean,
        headLean: lean * 0.5,
        footA: [0.14, 0.086, 0.28],
        footB: [-0.14, 0.086, -0.28],
        knee: [0.05, 0, 1],
        toeB: [-0.4, 0, 1],
        handA: hA,
        handB: [-hB[0], hB[1], hB[2]],
        elbow: [0.25, -1, -0.2],
        curl: 1,
      };
    },
    props: () => [],
  },

  // Upright exercise bike. One full pedal turn per cycle (80 turns a minute); the pedals are half a turn apart and
  // turn forward: front, bottom, back, top. The bike is drawn from tubes, a saddle, a flywheel and two pedals.
  stationaryBike: (() => {
    const C = [0, 0.34, 0.3]; // crank centre
    const R = 0.17; // pedal circle radius
    const PX = 0.1; // pedal side offset
    const pedalAt = (side, t, extra = 0) => {
      const phi = TAU * t + extra;
      return [side * PX, C[1] - R * Math.sin(phi), C[2] + R * Math.cos(phi)];
    };
    return {
      cam: SIDE,
      look: [0, 0.8, 0.2],
      dist: 1.15,
      loop: 0.75,
      pose: (t) => {
        const ankle = (p) => [p[0], p[1] + 0.1, p[2] - 0.12]; // the ball of the foot is on the pedal
        return {
          pelvis: [0, 1.04, -0.12],
          lean: 20,
          headLean: 8,
          footA: ankle(pedalAt(1, t)),
          footB: ankle(pedalAt(-1, t, Math.PI)),
          knee: [0.03, 0.5, 1],
          toe: [0, 0, 1],
          hand: [0.2, 1.15, 0.42],
          elbow: [0.4, -0.3, -0.6],
          ...OVERHAND,
          gripR: 0.02,
        };
      },
      props: (pts, t) => {
        const pA = pedalAt(1, t);
        const pB = pedalAt(-1, t, Math.PI);
        const crank = (p) => P.cyl([p[0] * 0.7, C[1], C[2]], p, 0.014, 'metal');
        const pedal = (p) => P.rbox(p, [0.09, 0.025, 0.11], 0, 'rubber', 0.008);
        return [
          // Floor frame
          P.tube([0, 0.05, -0.62], [0, 0.05, 0.72]),
          P.tube([-0.32, 0.05, -0.62], [0.32, 0.05, -0.62]),
          P.tube([-0.32, 0.05, 0.72], [0.32, 0.05, 0.72]),
          // Crank column, seat tube and rear brace
          P.tube([0, 0.05, C[2]], C),
          P.tube(C, [0, 0.88, -0.17]),
          P.tube([0, 0.05, -0.62], [0, 0.6, 0.074]),
          // Saddle and its post
          P.rbox([0, 0.905, -0.17], [0.22, 0.05, 0.3], 0, 'pad', 0.02),
          P.cyl([0, 0.86, -0.17], [0, 0.9, -0.17], 0.03, 'metal'),
          // Flywheel, fork and handlebar stem
          P.cyl([-0.03, 0.4, 0.62], [0.03, 0.4, 0.62], 0.17, 'metal'),
          P.cyl([-0.036, 0.4, 0.62], [0.036, 0.4, 0.62], 0.05, 'chrome'),
          P.tube([0, 0.05, 0.62], [0, 0.4, 0.62]),
          P.tube([0, 0.4, 0.62], [0, 1.15, 0.42]),
          P.tube(C, [0, 0.4, 0.62], 0.016),
          // Handlebar and grips
          P.cyl([-0.26, 1.15, 0.42], [0.26, 1.15, 0.42], 0.016, 'chrome'),
          P.cyl([0.14, 1.15, 0.42], [0.26, 1.15, 0.42], 0.02, 'rubber'),
          P.cyl([-0.26, 1.15, 0.42], [-0.14, 1.15, 0.42], 0.02, 'rubber'),
          P.rbox([0, 1.26, 0.46], [0.2, 0.12, 0.03], -20, 'rubber', 0.01),
          // Crank axle, cranks and pedals
          P.cyl([-0.07, C[1], C[2]], [0.07, C[1], C[2]], 0.03, 'chrome'),
          crank(pA),
          crank(pB),
          pedal(pA),
          pedal(pB),
        ];
      },
    };
  })(),
};
