// Stretches. Each one eases from a relaxed start (t = 0) into the stretched position (t = 1);
// the viewer holds the end position briefly. Units are metres, Y is up, the figure faces +Z,
// side A is +X (the figure's left).
import { FRONT, L, ON_FLOOR, SIDE, add, allFours, rad, sh } from '../pose-kit.js';

const clamp01 = (x) => Math.min(1, Math.max(0, x));
// Smooth 0 -> 1 ramp between t = a and t = b.
const ease = (a, b, x) => {
  const u = clamp01((x - a) / (b - a));
  return u * u * (3 - 2 * u);
};
// Direction in the forward-up plane: 0 deg = +Z (toward the feet when lying on the back), 90 = up.
const dir = (deg) => [0, Math.sin(rad(deg)), Math.cos(rad(deg))];
const mir = (p) => [-p[0], p[1], p[2]];
// Pull a hand target back inside the arm's reach so the hand follows as far as it can.
const reach = (S, p, max = 0.55) => {
  const d = [p[0] - S[0], p[1] - S[1], p[2] - S[2]];
  const len = Math.hypot(d[0], d[1], d[2]);
  return len <= max ? p : add(S, d, max / len);
};
// Knee of a leg that lies in a plane x = const (thigh = shin = 0.45), bowing toward +Z.
const kneeInPlane = (hip, ankle) => {
  const dy = ankle[1] - hip[1];
  const dz = ankle[2] - hip[2];
  const len = Math.hypot(dy, dz);
  const h = Math.sqrt(Math.max(0, 0.2025 - (len * len) / 4));
  const s = dy < 0 ? 1 : -1;
  return [hip[0], hip[1] + dy / 2 + s * h * (dz / len), hip[2] + dz / 2 - s * h * (dy / len)];
};

export const STRETCH_ANIMS = {
  // On all fours the hips sit back toward the heels while the hands stay put and the chest drops.
  childPose: {
    cam: SIDE,
    look: [0, 0.3, 0.15],
    dist: 1.1,
    pose: (t) => {
      const z = L(0, -0.36, t);
      // keeps the thigh length constant while the knees stay on the floor at z = 0.03
      const pelvis = [0, 0.07 + Math.sqrt(0.2025 - (z - 0.03) ** 2), z];
      return {
        ...allFours,
        pelvis,
        lean: L(82, 88, t),
        headLean: L(65, 105, t),
        hand: [0.2, 0.04, L(0.5, 0.62, t)],
        foot: [0.1, 0.07, -0.42],
      };
    },
    props: () => [],
  },

  // Face down; the torso pivots up about the pelvis while the hands press into the floor.
  cobraStretch: {
    cam: SIDE,
    look: [0, 0.3, 0.1],
    dist: 1.1,
    pose: (t) => ({
      pelvis: [0, 0.12, 0],
      lean: L(90, 52, t),
      headLean: L(90, 72, t),
      // The hands stay under the shoulders, which move back as the chest lifts.
      hand: L([0.26, 0.03, 0.4], [0.22, 0.03, 0.44], t),
      elbow: L([0.5, 0.4, -1], [0.4, 0.3, -1], t),
      ...ON_FLOOR,
      foot: [0.1, 0.09, -0.89],
      knee: [0, -1, 0],
      toe: [0, -0.3, -1],
    }),
    props: () => [],
  },

  // On the back; side A's thigh swings up toward the chest and both hands take the shin.
  kneeToChest: {
    cam: SIDE,
    look: [0, 0.3, 0.1],
    dist: 1.15,
    pose: (t) => {
      const pelvis = [0, 0.12, 0];
      const lean = -90;
      const hipA = [0.1, 0.12, 0];
      const phi = L(0, 130, t);
      const psi = phi - L(3, 130, t);
      const knee = add(hipA, dir(phi), 0.45);
      const ankle = add(knee, dir(psi), 0.45);
      const grab = add(knee, dir(psi), 0.15);
      const S = sh(pelvis, lean);
      // The hands set off as the knee does and meet the shin as soon as it comes within reach.
      const s = ease(0.05, 0.6, t);
      return {
        pelvis,
        lean,
        headLean: -90,
        footA: ankle,
        kneeA: [0, 1, 0],
        toeA: [0, L(0.6, 0.3, t), L(0.8, 0.9, t)],
        footB: [-0.1, 0.096, 0.894],
        kneeB: [0, 1, 0],
        toeB: [0, 1, 0.25],
        handA: reach(S, L([0.3, 0.05, -0.02], [0.16, grab[1], grab[2]], s)),
        handB: reach(mir(S), L([-0.3, 0.05, -0.02], [0.04, grab[1], grab[2]], s)),
        elbow: [1, 0.5, 0],
        curl: L(0.3, 0.7, s),
      };
    },
    props: () => [],
  },

  // On the back; side A's ankle crosses B's thigh and B's thigh is drawn toward the chest.
  figureFourStretch: {
    cam: SIDE,
    look: [0, 0.3, 0.05],
    dist: 1.15,
    pose: (t) => {
      const pelvis = [0, 0.12, 0];
      const lean = -90;
      const hipB = [-0.1, 0.12, 0];
      const phi = L(55, 122, t);
      const psi = L(-65, -5, t);
      const dB = dir(phi);
      const knB = add(hipB, dB, 0.45);
      const footB = add(knB, dir(psi), 0.45);
      const quad = [0, Math.cos(rad(phi)), -Math.sin(rad(phi))]; // front of B's thigh
      const sA = ease(0.05, 0.75, t);
      const rest = add(add(hipB, dB, 0.36), quad, 0.075);
      const ankA = L([0.12, 0.086, 0.45], [-0.06, rest[1], rest[2]], sA);
      const back = add(add(hipB, dB, 0.2), quad, -0.07); // behind B's thigh
      const S = sh(pelvis, lean);
      const sH = ease(0.15, 0.65, t);
      return {
        pelvis,
        lean,
        headLean: -90,
        footA: ankA,
        kneeA: L([0, 1, 0], [1, 0.3, -0.3], sA),
        toeA: L([0, 0, 1], [-0.7, 0.3, -0.3], sA),
        footB,
        kneeB: [0, 1, 0],
        toeB: L([0, 0, 1], [0, 0.8, 0.5], t),
        handA: reach(S, L([0.32, 0.05, 0.05], [-0.04, back[1], back[2]], sH)),
        handB: reach(mir(S), L([-0.32, 0.05, 0.05], [-0.16, back[1], back[2]], sH)),
        elbow: [1, 0.5, 0],
        curl: L(0.3, 0.7, sH),
      };
    },
    props: () => [],
  },

  // On the back; side A's leg rises toward vertical and the hands take the back of the thigh.
  lyingHamstringStretch: {
    cam: SIDE,
    look: [0, 0.4, 0.1],
    dist: 1.15,
    pose: (t) => {
      const pelvis = [0, 0.12, 0];
      const lean = -90;
      const th = L(30, 85, t);
      const d = dir(th);
      const back = [0, Math.cos(rad(th)), -Math.sin(rad(th))]; // back of the thigh
      const hipA = [0.1, 0.12, 0];
      const hold = add(add(hipA, d, L(0.12, 0.26, t)), back, 0.075);
      const S = sh(pelvis, lean);
      const s = ease(0.05, 0.55, t);
      return {
        pelvis,
        lean,
        headLean: -90,
        footA: add(hipA, d, 0.895),
        kneeA: [0, -back[1], -back[2]],
        toeA: back,
        footB: [-0.1, 0.096, 0.894],
        kneeB: [0, 1, 0],
        toeB: [0, 1, 0.25],
        handA: reach(S, L([0.3, 0.05, -0.05], [hold[0] + 0.05, hold[1], hold[2]], s)),
        handB: reach(mir(S), L([-0.3, 0.05, -0.05], [hold[0] - 0.05, hold[1], hold[2]], s)),
        elbow: [1, 0.3, 0],
        curl: L(0.3, 0.7, s),
      };
    },
    props: () => [],
  },

  // Half-kneeling lunge; the hips glide forward and down while the front shin ends vertical.
  hipFlexorStretch: {
    cam: SIDE,
    look: [0, 0.5, 0.15],
    dist: 1.1,
    pose: (t) => {
      const z = L(0, 0.286, t);
      // the back knee stays at z = 0 on the floor, so the thigh length stays 0.45
      const pelvis = [0, 0.07 + Math.sqrt(0.2025 - z * z), z];
      return {
        pelvis,
        lean: L(0, 6, t),
        footA: [0.1, 0.086, 0.72],
        kneeA: [0, 1, 0],
        footB: [-0.1, 0.07, -0.45],
        kneeB: [0, -0.6, 1],
        toeB: [0, -0.3, -1],
        hand: [0.2, pelvis[1] + 0.03, pelvis[2] - 0.02],
        elbow: [1, 0, -0.2],
        curl: 0.4,
      };
    },
    props: () => [],
  },

  // Standing on B's leg; side A's heel is drawn up to the buttock with A's hand.
  standingQuadStretch: {
    cam: SIDE,
    look: [0, 0.8, 0],
    pose: (t) => {
      const pelvis = [0, 0.95, 0];
      const S = sh(pelvis, 0);
      const ank = L([0.1, 0.15, -0.3], [0.05, 0.95, -0.2], t);
      // The foot turns from toes-down on the floor to toes-up as the heel reaches the buttock.
      const toeAng = rad(L(-30, 95, t));
      const toeA = [0, Math.sin(toeAng), -Math.cos(toeAng)];
      const grab = add(ank, toeA, 0.08);
      const s = ease(0.2, 0.85, t);
      return {
        pelvis,
        lean: 0,
        headLean: 0,
        footA: ank,
        kneeA: L([0, -0.3, 1], [0, -1, 0], t),
        toeA,
        footB: [-0.06, 0.086, 0],
        kneeB: [0, 0, 1],
        handA: reach(S, L([0.27, 0.92, 0.03], grab, s)),
        elbowA: [0.3, -0.5, -1],
        curlA: L(0.3, 0.7, s),
        handB: L([-0.27, 0.92, 0.03], [-0.74, 1.33, 0.04], t),
        elbowB: L([-0.3, -0.2, -1], [0, -0.3, -1], t),
        curlB: 0.3,
      };
    },
    props: () => [],
  },

  // Staggered stance; the body and the straight back leg lean forward as one line.
  standingCalfStretch: {
    cam: SIDE,
    look: [0, 0.65, 0.05],
    dist: 1.1,
    pose: (t) => {
      const beta = L(23, 38, t);
      const pelvis = [0, 0.086 + 0.895 * Math.cos(rad(beta)), -0.35 + 0.895 * Math.sin(rad(beta))];
      const lean = L(0, 38, t);
      const hipA = [0.1, pelvis[1], pelvis[2]];
      const ankA = [0.1, 0.086, 0.35];
      const knee = kneeInPlane(hipA, ankA);
      const td = [knee[1] - hipA[1], knee[2] - hipA[2]];
      const tl = Math.hypot(td[0], td[1]);
      const n = [td[1] / tl, -td[0] / tl]; // upward-forward normal of the thigh (y, z)
      const on = [0, hipA[1] + td[0] * 0.55 + n[0] * 0.075, hipA[2] + td[1] * 0.55 + n[1] * 0.075];
      const S = sh(pelvis, lean);
      const s = ease(0.25, 0.8, t);
      const restY = pelvis[1] - 0.02;
      return {
        pelvis,
        lean,
        headLean: L(0, 15, t),
        footA: ankA,
        kneeA: [0, 0, 1],
        footB: [-0.1, 0.086, -0.35],
        kneeB: [0, 0, 1],
        toe: [0, 0, 1],
        handA: reach(S, L([0.26, restY, 0.03], [0.16, on[1], on[2]], s)),
        handB: reach(mir(S), L([-0.26, restY, 0.03], [0.04, on[1], on[2]], s)),
        elbow: [1, 0.2, -0.3],
        curl: L(0.3, 0.6, s),
      };
    },
    props: () => [],
  },

  // Standing; side A's arm is drawn across the chest and B's forearm hooks under it.
  crossBodyShoulderStretch: {
    cam: FRONT,
    look: [0, 1.0, 0],
    dist: 1.0,
    pose: (t) => {
      const bump = [0, 0, 0.12 * Math.sin(Math.PI * t)];
      return {
        foot: [0.11, 0.086, 0],
        handA: add(L([0.27, 0.92, 0.03], [-0.22, 1.4, 0.32], t), bump),
        elbowA: L([0.3, -0.2, -1], [0, -0.6, 0.6], t),
        curlA: 0.4,
        handB: add(L([-0.27, 0.92, 0.03], [-0.11, 1.31, 0.17], t), bump),
        elbowB: L([-0.3, -0.2, -1], [-0.4, -1, 0.2], t),
        curlB: L(0.3, 0.7, t),
      };
    },
    props: () => [],
  },

  // Standing; clasped hands behind the hips straighten and lift as the chest opens.
  chestOpener: {
    handsOk: ['clash'], // the hands are clasped behind the back
    cam: SIDE,
    look: [0, 1.05, -0.1],
    pose: (t) => ({
      lean: L(0, -8, t),
      headLean: L(0, -6, t),
      foot: [0.11, 0.086, 0],
      handA: L([0.05, 0.95, -0.17], [0.07, 1.07, -0.45], t),
      handB: L([-0.05, 0.95, -0.17], [-0.07, 1.07, -0.45], t),
      elbow: [0.6, -0.2, -1],
      handFwd: [-0.62, -0.75, -0.2],
      handPalm: [-0.75, 0.62, 0],
      curl: 0.7,
    }),
    props: () => [],
  },
};
