// Home upper-body batch: floor pulls, towel curl, wall work, two dumbbell floor moves, open book.
// Units are metres, Y is up, the figure faces +Z, side A is +X (the figure's left).
import * as P from '../props.js';
import { CUP_X, FRONT, L, ON_FLOOR, QUARTER, SIDE, add, cupDb, cupHands, norm, plankBody, rad, sh } from '../pose-kit.js';

const UPPER = 0.3; // real limb lengths of the rig
const FORE = 0.27;

// Arm from an upper-arm direction and a forearm direction, using the rig's own lengths.
const fk = (S, u, f) => {
  u = norm(u);
  return { hand: add(add(S, u, UPPER), norm(f), FORE), elbow: u };
};

// A straight leg to the floor behind a face-down body.
const legBehind = (pelvis) => ({ foot: [0.1, 0.1, pelvis[2] - 0.88], knee: [0, -1, 0], toe: [0, -0.5, -1] });

// Lying on the back on the floor with the knees bent.
const SUPINE = { pelvis: [0, 0.12, 0], lean: -90, headLean: -90, foot: [0.15, 0.086, 0.55], knee: [0.1, 1, 0] };
const SUPINE_SHOULDER = [0.2, 0.12, -0.5];

// The wall: a thin box whose face is at z = zFace, seen from the +Z side.
const wall = (zFace) => P.box([0, 1.1, zFace - 0.03], [1.8, 2.3, 0.06], 0, 'frame');

// A simple chair: seat top at 0.43 m, backrest behind the figure.
const CHAIR = [
  P.rbox([0, 0.4, -0.02], [0.5, 0.06, 0.46], 0, 'pad'),
  P.tube([0.22, 0.03, 0.18], [0.22, 0.38, 0.18], 0.018),
  P.tube([-0.22, 0.03, 0.18], [-0.22, 0.38, 0.18], 0.018),
  P.tube([0.22, 0.03, -0.2], [0.22, 0.9, -0.2], 0.018),
  P.tube([-0.22, 0.03, -0.2], [-0.22, 0.9, -0.2], 0.018),
  P.rbox([0, 0.72, -0.22], [0.46, 0.2, 0.04], 0, 'pad'),
];

export const HOME_UPPER_ANIMS = {
  // Face down, arms reach overhead just off the floor; the elbows pull down toward the ribs. t = 0 reach, t = 1 elbows at ribs.
  proneLatPull: {
    cam: SIDE,
    look: [0, 0.2, 0.1],
    dist: 1.25,
    pose: (t) => {
      const pelvis = [0, 0.12, -0.3];
      const lean = L(88, 80, t);
      const S = sh(pelvis, lean);
      const arm = fk(S, L([0.25, -0.1, 0.96], [0.5, -0.2, -0.84], t), L([0.25, -0.1, 0.96], [0.4, 0.3, 0.85], t));
      return {
        pelvis,
        lean,
        headLean: lean,
        hand: [arm.hand[0], Math.max(0.05, arm.hand[1]), arm.hand[2]],
        elbow: arm.elbow,
        grip: 0,
        curl: 0.3,
        ...legBehind(pelvis),
      };
    },
    props: () => [],
  },

  // Face down, straight arms sweep from overhead out to the side and round to the hips, palms down.
  // t = 0 arms overhead, t = 1 arms by the hips.
  reverseSnowAngel: {
    cam: SIDE,
    look: [0, 0.2, 0.05],
    dist: 1.3,
    pose: (t) => {
      const pelvis = [0, 0.12, -0.3];
      const lean = 82;
      const S = sh(pelvis, lean);
      const a = rad(L(15, 170, t));
      const dir = [Math.sin(a), 0, Math.cos(a)];
      return {
        pelvis,
        lean,
        headLean: lean,
        hand: [S[0] + 0.55 * dir[0], 0.1, S[2] + 0.55 * dir[2]],
        elbow: [0, 1, 0],
        handFwd: dir,
        handPalm: [0, -1, 0],
        curl: 0.2,
        ...legBehind(pelvis),
      };
    },
    props: () => [],
  },

  // Seated on a chair, a towel under side A's foot, both hands on its ends. t = 0 arms nearly straight, t = 1 hands at the shoulders.
  towelCurl: {
    cam: SIDE,
    look: [0, 0.65, 0.3],
    dist: 1.25,
    pose: (t) => {
      const pelvis = [0, 0.5, 0];
      const S = sh(pelvis, 0);
      const hand = L(add(S, [-0.1, -0.22, 0.48]), add(S, [-0.1, 0, 0.22]), t);
      hand[2] += 0.06 * Math.sin(Math.PI * t);
      // The foot is held out in front and draws in a little as the hands rise, so the towel keeps its length.
      return {
        pelvis,
        lean: 0,
        headLean: 0,
        hand,
        elbow: [0.2, -1, -0.4],
        curl: 1,
        gripR: 0.012,
        footA: [0.15, L(0.47, 0.62, t), L(0.86, 0.61, t)],
        kneeA: [0, 1, 0.2],
        toeA: [0, 0, 1],
        footB: [-0.18, 0.086, 0.42],
        kneeB: [0, 1, 0.4],
      };
    },
    props: (pts) => {
      const under = add(pts.anA.toArray(), [0, -0.07, 0.09]);
      const l = add(under, [-0.07, 0, 0]);
      const r = add(under, [0.07, 0, 0]);
      return [
        ...CHAIR,
        // towel: from each hand down to under the foot, with a loop across the sole
        ...P.strand(pts, 'A', under, 0.014).specs,
        ...P.strand(pts, 'B', under, 0.014).specs,
        P.cyl(l, r, 0.014, 'rope'),
      ];
    },
  },

  // Seated tall, side A's leg out in front with the heel down and a towel round the sole. t = 0 arms long, t = 1 elbows back, hands at the lower ribs.
  towelRow: {
    cam: SIDE,
    look: [0, 0.6, 0.4],
    dist: 1.3,
    pose: (t) => ({
      pelvis: [0, 0.5, 0],
      lean: 0,
      headLean: 0,
      hand: L([0.11, 1.0, 0.55], [0.14, 0.8, 0.17], t),
      elbow: [0.25, 0, -1],
      thumbTo: [0, 0.93, -0.35], // the towel runs up through the fists
      curl: 1,
      gripR: 0.012,
      footA: [0.15, 0.13, L(0.72, 0.76, t)],
      kneeA: [0, 1, 0.1],
      toeA: [0, 0.6, 1],
      footB: [-0.18, 0.086, 0.42],
      kneeB: [0, 1, 0.4],
    }),
    props: (pts) => {
      const under = add(pts.anA.toArray(), [0, 0.07, 0.12]);
      return [
        ...CHAIR,
        ...P.strand(pts, 'A', under, 0.014).specs,
        ...P.strand(pts, 'B', under, 0.014).specs,
        P.cyl(add(under, [-0.07, 0, 0]), add(under, [0.07, 0, 0]), 0.014, 'rope'),
      ];
    },
  },

  // Hands on a wall at chest height, body straight and leaning in. t = 0 chest near the wall, t = 1 arms straight.
  wallPushUp: {
    cam: SIDE,
    look: [0, 1.0, 0.55],
    dist: 1.25,
    pose: (t) => {
      const zWall = 1.0;
      const reach = 0.86; // ankle to hip
      const sz = L(0.7, 0.45, t); // shoulder depth: the head stays clear of the wall
      const a = Math.asin(sz / (reach + 0.5));
      const lean = (a * 180) / Math.PI;
      return {
        pelvis: [0, 0.086 + reach * Math.cos(a), reach * Math.sin(a)],
        lean,
        headLean: lean - 24,
        foot: [0.09, 0.086, 0],
        knee: [0, 0.1, 1],
        toe: [0, -0.25, 1],
        hand: [0.25, 1.3, zWall - 0.01],
        elbow: [0.25, -1, -0.3],
        handFwd: [0, 1, 0],
        handPalm: [0, 0, 1],
        curl: 0.2,
      };
    },
    props: () => [wall(1.0)],
  },

  // Push-up with the hands about 20 cm apart and the elbows brushing the ribs. t = 0 chest near the floor, t = 1 arms straight.
  closePushUp: {
    cam: SIDE,
    look: [0, 0.3, -0.6],
    pose: (t) => ({
      ...plankBody(L(0.2, 0.58, t)),
      hand: [0.1, 0.03, 0],
      elbow: [0.15, 0.2, -1],
      ...ON_FLOOR,
      curl: 0.2,
    }),
    props: () => [],
  },

  // Back against a wall, arms in a goalpost (elbows at shoulder height, forearms up). t = 0 goalpost, t = 1 arms overhead.
  wallSlide: {
    cam: FRONT,
    look: [0, 1.25, 0],
    dist: 1.1,
    pose: (t) => {
      const pelvis = [0, 0.95, 0];
      const S = sh(pelvis, 0);
      const au = rad(L(0, 60, t));
      const af = rad(L(90, 78, t));
      const arm = fk(S, [Math.cos(au), Math.sin(au), -0.03], [Math.cos(af), Math.sin(af), 0]);
      return {
        pelvis,
        lean: 0,
        headLean: 0,
        foot: [0.11, 0.086, 0.06],
        knee: [0.05, 0, 1],
        hand: [arm.hand[0], arm.hand[1], -0.02],
        elbow: arm.elbow,
        handFwd: [0, 1, 0],
        handPalm: [0, 0, 1],
        curl: 0.3,
      };
    },
    props: () => [wall(-0.12)],
  },

  // Lying on the back, one dumbbell held in both hands; it travels in an arc over the head. t = 0 near the floor behind the head, t = 1 above the chest.
  dbPullover: {
    cam: QUARTER,
    look: [0, 0.4, -0.55],
    dist: 1.05,
    pose: (t) => {
      const r = 0.5;
      const psi = rad(L(76, -10, t));
      const S = SUPINE_SHOULDER;
      const y = S[1] + r * Math.cos(psi);
      const z = S[2] - r * Math.sin(psi);
      return {
        ...SUPINE,
        hand: [CUP_X, y, z],
        elbow: [1, 0.3, 0],
        // Palms against the underside of the top head; the dumbbell tips back with the arms.
        ...cupHands(psi * 0.65),
      };
    },
    props: (pts, t) => cupDb(pts, rad(L(76, -10, t)) * 0.65),
  },

  // Lying on the back, dumbbells in both hands, arms open like wings. t = 0 arms open, t = 1 hands together above the chest.
  dbFloorFly: {
    cam: FRONT,
    look: [0, 0.35, -0.45],
    dist: 0.85,
    pose: (t) => {
      const r = 0.52;
      // The arms open to the floor with the palms up and close until the dumbbells are
      // side by side above the chest, palms facing each other.
      const th = rad(L(6, 99, t));
      const S = SUPINE_SHOULDER;
      return {
        ...SUPINE,
        hand: [S[0] + r * Math.cos(th), S[1] + r * Math.sin(th), S[2] + L(0, 0.1, t)],
        elbow: [L(0.3, 1, t), L(-1, -0.1, t), 0],
        handFwd: [Math.cos(th), Math.sin(th), 0],
        handPalm: [-Math.sin(th), Math.cos(th), 0],
        curl: 1,
      };
    },
    props: (pts) => [...P.dbs(pts)],
  },

  // Side-lying (built standing, then tipped onto side A: the head ends up toward +X). Hips and knees bent 90 degrees,
  // both arms out in front. Side B's arm opens in an arc over and behind. t = 0 palms together, t = 1 arm open behind.
  openBook: {
    cam: [0.6, 2.3, 2.6],
    look: [0.45, 0.3, -0.05],
    dist: 1.0,
    pose: (t) => {
      const th = rad(L(-19, 125, t));
      const open = rad(L(0, 125, t));
      const r = 0.52;
      const SB = [-0.2, 1.43, 0];
      return {
        gRot: [0, 0, -90],
        gPos: [-0.6, 0.25, 0],
        pelvis: [0, 0.95, 0],
        lean: 0,
        headLean: 0,
        footA: [0.11, 0.5, 0.45],
        footB: [-0.11, 0.5, 0.45],
        kneeA: [0, 0, 1],
        kneeB: [0, 0, 1],
        handA: [0.075, 1.43, 0.5],
        elbowA: [0, -1, 0],
        handB: [SB[0] - r * Math.sin(th), SB[1], SB[2] + r * Math.cos(th)],
        elbowB: [0, -1, 0],
        // Palms flat together at the start; the top hand then turns open with its arm.
        handFwdA: [0, 0, 1],
        handPalmA: [-1, 0, 0],
        handFwdB: [-Math.sin(open), 0, Math.cos(open)],
        handPalmB: [Math.cos(open), 0, Math.sin(open)],
        curl: 0.1,
      };
    },
    props: () => [],
  },
};
