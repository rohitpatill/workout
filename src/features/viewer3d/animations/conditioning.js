// Conditioning batch: cardio and floor core moves, plus four dumbbell lifts.
// Units are metres, Y is up, the figure faces +Z, side A is +X (the figure's left).
import { torsoDir, frontDir, chestOf } from '../rig.js';
import * as P from '../props.js';
import { CUP_X, FRONT, L, ON_FLOOR, QUARTER, SIDE, add, cupDb, cupHands, norm, rad, sh } from '../pose-kit.js';

const TAU = Math.PI * 2;
const UPPER = 0.3; // real limb lengths of the rig
const FORE = 0.27;

// Arm from an upper-arm direction and a forearm direction, using the rig's own lengths.
const fk = (S, u, f) => {
  u = norm(u);
  return { hand: add(add(S, u, UPPER), norm(f), FORE), elbow: u };
};

// Lying on the back on the floor.
const LYING = { pelvis: [0, 0.12, 0] };

// Hands beside the head, elbows out, for crunches. The head centre is chest + 0.2 along the neck.
function handsBesideHead(lean, headLean) {
  const head = add(chestOf(LYING.pelvis, lean), torsoDir(headLean), 0.2);
  return { hand: add(head, [0.13, 0.0, -0.03]), elbow: [1, 0.1, -0.4], curl: 0.3 };
}

export const CONDITIONING_ANIMS = {
  // Straight-arm plank; the knees drive forward alternately. A leg forward at t = 0.
  mountainClimber: {
    cam: SIDE,
    look: [0, 0.3, -0.6],
    dist: 1.15,
    loop: 0.8,
    pose: (t) => {
      const p = TAU * t;
      // Straight arms, hips a touch high so the driving knee clears the floor.
      const sA = 0.5 + 0.5 * Math.cos(p); // 1 = knee forward, 0 = leg straight back
      const sB = 1 - sA;
      const foot = (sd, s) => [sd * 0.09, 0.14 + 0.18 * Math.sin(Math.PI * s) + 0.08 * s, L(-1.26, -0.66, s)];
      return {
        pelvis: [0, 0.54, -0.5],
        lean: 85.4,
        headLean: 65,
        footA: foot(1, sA),
        footB: foot(-1, sB),
        kneeA: [0.15, 0.2, 1],
        kneeB: [-0.15, 0.2, 1],
        // The foot of the leg that is coming forward hangs more toes-down.
        toeA: norm(L([0, -0.75, 0.66], [0, -1, 0.1], sA)),
        toeB: norm(L([0, -0.75, 0.66], [0, -1, 0.1], sB)),
        hand: [0.26, 0.03, -0.02],
        elbow: [0.6, 0.2, -1],
        ...ON_FLOOR,
      };
    },
    props: () => [],
  },

  // Feet jump apart as the arms swing overhead, then back together. Together at t = 0.
  jumpingJack: {
    cam: FRONT,
    look: [0, 1.0, 0],
    dist: 1.2,
    loop: 1.0,
    pose: (t) => {
      const c = Math.cos(TAU * t);
      const j = 0.5 - 0.5 * c; // 0 = together, 1 = apart
      const air = 4 * j * (1 - j); // 1 mid-jump
      const pelvis = [0, 0.95 - 0.045 * j + 0.05 * air, 0];
      const S = sh(pelvis, 0);
      const a = rad(8 + 160 * j);
      const hand = add(S, [Math.sin(a), -Math.cos(a), 0.03], 0.55);
      return {
        pelvis,
        foot: [0.1 + 0.28 * j, 0.086 + 0.14 * air, 0],
        knee: [0.1 + 0.25 * j, 0, 1],
        toe: [0.25 * j, 0, 1],
        hand,
        elbow: [0, 0, -1],
        curl: 0.4,
      };
    },
    props: () => [],
  },

  // Running on the spot, each knee to hip height, arms opposite the legs. A knee up at t = 0.25.
  highKnees: {
    cam: SIDE,
    look: [0, 0.95, 0.1],
    dist: 1.1,
    loop: 0.7,
    pose: (t) => {
      const p = TAU * t;
      const pelvis = [0, 0.93 + 0.02 * Math.cos(2 * p), 0];
      const lean = 4;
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
        toeA: [0, -0.6 * eA, 1],
        toeB: [0, -0.6 * eB, 1],
        handA: aA.hand,
        elbowA: aA.elbow,
        handB: aB.hand,
        elbowB: aB.elbow,
        curl: 0.6,
      };
    },
    props: () => [],
  },

  // Crunch: shoulders curl a few centimetres off the floor. t = 0 flat, t = 1 curled.
  crunch: {
    cam: SIDE,
    look: [0, 0.3, -0.05],
    pose: (t) => {
      const lean = L(-90, -76, t);
      const headLean = L(-90, -64, t);
      return {
        ...LYING,
        lean,
        headLean,
        foot: [0.14, 0.086, 0.55],
        knee: [0.15, 1, 0],
        ...handsBesideHead(lean, headLean),
      };
    },
    props: () => [],
  },

  // Bicycle crunch: shoulders raised, legs pedal. A knee in at t = 0.
  bicycleCrunch: {
    cam: SIDE,
    look: [0, 0.35, 0.1],
    loop: 1.6,
    pose: (t) => {
      const p = TAU * t;
      const lean = -78;
      const headLean = -68;
      const leg = (sd, ph) => [sd * 0.12, 0.425 + 0.175 * Math.cos(ph), 0.6 - 0.2 * Math.cos(ph) + 0.1 * Math.sin(ph)];
      return {
        ...LYING,
        lean,
        headLean,
        footA: leg(1, p),
        footB: leg(-1, p + Math.PI),
        kneeA: [0.12, 1, -0.1],
        kneeB: [-0.12, 1, -0.1],
        toeA: [0, 0.8, 0.6],
        toeB: [0, 0.8, 0.6],
        ...handsBesideHead(lean, headLean),
      };
    },
    props: () => [],
  },

  // Lying leg raise: straight legs from just above the floor to vertical. t = 0 low, t = 1 vertical.
  lyingLegRaise: {
    cam: SIDE,
    look: [0, 0.5, 0.3],
    dist: 1.05,
    pose: (t) => {
      const a = rad(L(10, 86, t));
      const foot = add([0.1, 0.12, 0], [0, Math.sin(a), Math.cos(a)], 0.89);
      const front = [0, Math.cos(a), -Math.sin(a)]; // the kneecap faces up, then toward the head
      return {
        ...LYING,
        lean: -90,
        headLean: -90,
        foot,
        knee: front,
        toe: front,
        hand: [0.3, 0.03, -0.02],
        elbow: [1, 0, -0.2],
        ...ON_FLOOR,
      };
    },
    props: () => [],
  },

  // Dumbbell floor press: upper arms rest on the floor at the bottom. t = 0 bottom, t = 1 straight arms.
  dbFloorPress: {
    cam: QUARTER,
    look: [0, 0.4, -0.15],
    dist: 0.9,
    pose: (t) => ({
      ...LYING,
      lean: -90,
      headLean: -90,
      foot: [0.15, 0.086, 0.55],
      knee: [0.1, 1, 0],
      hand: L([0.42, 0.34, -0.3], [0.2, 0.66, -0.42], t),
      elbow: L([0.9, -0.8, 0.6], [0.8, 0, 0.1], t),
      // Dumbbells in one line across the body, palms toward the feet, forearms upright.
      handFwd: [0, 1, 0],
      handPalm: [0, 0, 1],
      curl: 1,
    }),
    props: (pts) => [...P.dbs(pts)],
  },

  // Dumbbell Romanian deadlift: flat back, dumbbells slide down the thighs. t = 0 hinged, t = 1 standing.
  dbRdl: {
    cam: SIDE,
    look: [0, 0.8, 0.1],
    pose: (t) => {
      const pelvis = L([0, 0.88, -0.27], [0, 0.95, 0], t);
      const lean = L(75, 2, t);
      const S = sh(pelvis, lean);
      return {
        pelvis,
        lean,
        headLean: L(48, 0, t),
        foot: [0.12, 0.086, 0],
        knee: [0.1, 0, 1],
        hand: [0.24, S[1] - 0.545, S[2] + L(-0.01, 0.12, t)],
        elbow: [0.3, 0, -1],
        // Overhand: palms facing the legs, the dumbbells level and across the thighs.
        handFwd: [0, -1, 0],
        handPalm: [0, 0, -1],
        curl: 1,
      };
    },
    props: (pts) => P.dbs(pts),
  },

  // Dumbbell bent-over row: hinged about 60 degrees, elbows pull back. t = 0 hanging, t = 1 rowed.
  dbBentOverRow: {
    cam: SIDE,
    look: [0, 0.85, 0.05],
    pose: (t) => {
      const pelvis = [0, 0.9, -0.28];
      const lean = 60;
      const S = sh(pelvis, lean);
      const rowed = add(add(pelvis, torsoDir(lean), 0.32), frontDir(lean), 0.12);
      const hang = [0.23, S[1] - 0.54, S[2] + 0.03];
      return {
        pelvis,
        lean,
        headLean: 45,
        foot: [0.12, 0.086, 0],
        knee: [0.1, 0, 1],
        hand: L(hang, [0.25, rowed[1], rowed[2]], t),
        elbow: L([0.3, 0, -1], [0.3, 0.7, -1], t),
        // Palms facing each other, so the dumbbells point front to back beside the body.
        handFwd: L([0, -1, 0.1], [0, -1, 0.75], t),
        handPalm: [-1, 0, 0],
        curl: 1,
      };
    },
    props: (pts) => P.dbs(pts),
  },

  // One dumbbell in both hands behind the head, straightening overhead. t = 0 behind the head, t = 1 overhead.
  dbOverheadTricepsExt: {
    cam: SIDE,
    look: [0, 1.05, -0.05],
    dist: 1.3,
    pose: (t) => {
      const pelvis = [0, 0.95, 0];
      const S = sh(pelvis, 0);
      const u = norm(L([-0.05, 1, -0.05], [-0.28, 0.96, -0.06], t));
      // The palms cup the top head of the dumbbell. The forearm swings from behind the head (112 degrees
      // from straight up) to vertical, turning about the elbow.
      const fx = Math.max(-0.7, Math.min(0.7, (CUP_X - (S[0] + UPPER * u[0])) / FORE));
      const r = Math.sqrt(1 - fx * fx);
      const ph = rad(L(112, 5, t));
      const f = [fx, r * Math.cos(ph), -r * Math.sin(ph)];
      const arm = fk(S, u, f);
      return { pelvis, foot: [0.12, 0.086, 0], knee: [0.1, 0, 1], hand: arm.hand, elbow: arm.elbow, ...cupHands(rad(L(45, 0, t)), 0.75) };
    },
    props: (pts, t) => cupDb(pts, rad(L(45, 0, t))),
  },
};
