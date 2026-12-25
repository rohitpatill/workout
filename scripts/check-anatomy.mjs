// Checks that animations stay inside what a human body can do: joint ranges (shoulder,
// elbow, wrist, hip, knee, ankle, neck) and limbs passing through the body. It works on
// the solved joint points, so it needs no 3D model.
//
//   node scripts/check-anatomy.mjs src/features/viewer3d/poses.js [--only name,name] [--quiet]
//
// The limits are generous end-of-range values for a healthy adult; a pose that fails is
// one a person could not get into, not merely a hard one. Each rule has a short code so
// an animation can declare a known exception: `anatomyOk: ['wrist-ext']`.
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import * as THREE from 'three';

const { solve, torsoDir, frontDir, trunkFrames } = await import(new URL('../src/features/viewer3d/rig.js', import.meta.url).href);

const args = process.argv.slice(2);
const file = args.find((x) => !x.startsWith('--'));
if (!file) {
  console.error('usage: node scripts/check-anatomy.mjs <animation file> [--only a,b] [--quiet]');
  process.exit(2);
}
const only = args.includes('--only') ? args[args.indexOf('--only') + 1].split(',') : null;
const quiet = args.includes('--quiet');
const mod = await import(pathToFileURL(resolve(file)).href);
const anims = Object.assign({}, ...Object.values(mod).filter((v) => v && typeof v === 'object' && Object.values(v).some((x) => typeof x?.pose === 'function')));

const V = (a) => new THREE.Vector3(a[0], a[1], a[2]);
const deg = (r) => (r * 180) / Math.PI;
const angle = (a, b) => deg(a.angleTo(b));
const mirror = (a) => [-a[0], a[1], a[2]];
const DEFAULT = { elbow: [0.3, -0.2, -1], knee: [0.12, 0, 1], toe: [0, 0, 1] };
const TIMES = [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1];

// Distance from point p to the segment a-b.
function segDist(p, a, b) {
  const ab = b.clone().sub(a);
  const u = Math.min(1, Math.max(0, p.clone().sub(a).dot(ab) / Math.max(ab.lengthSq(), 1e-9)));
  return p.distanceTo(a.clone().addScaledVector(ab, u));
}

function checkPose(pose, t, warn) {
  const pts = solve(pose);
  const lean = pose.lean ?? 0;
  const up = V(torsoDir(lean));
  const front = V(frontDir(lean));
  const right = new THREE.Vector3(1, 0, 0);
  const at = `t=${t}`;

  // ----- trunk: sideways bend and rotation of the spine, and of the neck on top of it -----
  const { side = 0, twist = 0, headSide = 0, headTurn = 0 } = pose;
  if (Math.abs(side) > 35) warn('trunk-side', `trunk bent ${Math.abs(side).toFixed(0)}° sideways (limit 35) at ${at}`);
  if (Math.abs(twist) > 50) warn('trunk-twist', `chest turned ${Math.abs(twist).toFixed(0)}° against the hips (limit 50) at ${at}`);
  if (Math.abs(headSide) > 45) warn('neck-side', `head tilted ${Math.abs(headSide).toFixed(0)}° sideways (limit 45) at ${at}`);
  if (Math.abs(headTurn) > 75) warn('neck-turn', `head turned ${Math.abs(headTurn).toFixed(0)}° (limit 75) at ${at}`);
  const { chest } = trunkFrames(pose); // the shoulders move in the chest's own frame

  // ----- neck -----
  const neck = (pose.headLean ?? lean) - lean;
  if (neck > 62) warn('neck-flex', `head bent ${neck.toFixed(0)}° forward of the torso (limit 60) at ${at}`);
  if (neck < -62) warn('neck-ext', `head bent ${(-neck).toFixed(0)}° back from the torso (limit 60) at ${at}`);

  for (const [key, s] of [['A', 1], ['B', -1]]) {
    const pick = (name) => pose[name + key] ?? (pose[name] === undefined ? (DEFAULT[name] ? (s > 0 ? DEFAULT[name] : mirror(DEFAULT[name])) : null) : s > 0 || typeof pose[name] === 'number' ? pose[name] : mirror(pose[name]));
    const out = right.clone().multiplyScalar(s); // away from the body's midline on this side
    const S = pts['sh' + key];
    const E = pts['el' + key];
    const H = pts['ha' + key];
    const u = E.clone().sub(S).normalize();
    const f = H.clone().sub(E).normalize();

    // ----- shoulder: where the upper arm points, in the chest's own frame -----
    const chestOut = chest.left.clone().multiplyScalar(s);
    const uOut = u.dot(chestOut);
    const uFwd = u.dot(chest.front);
    const uUp = u.dot(chest.up);
    if (uUp <= 0.2 && uFwd < -0.94) warn('shoulder-ext', `arm ${key}: upper arm ${deg(Math.asin(Math.min(1, -uFwd))).toFixed(0)}° behind the body (limit 70) at ${at}`);
    if (uUp > 0.2 && uFwd < -0.71) warn('shoulder-back', `arm ${key}: raised upper arm ${deg(Math.asin(Math.min(1, -uFwd))).toFixed(0)}° behind the shoulder line (limit 45) at ${at}`);
    if (uFwd < 0.15 && uOut < -0.3) warn('shoulder-cross', `arm ${key}: upper arm crosses the body without being in front of it at ${at}`);
    if (uFwd >= 0.15 && uOut < -0.82) warn('shoulder-cross', `arm ${key}: upper arm reaches too far across the chest at ${at}`);

    // ----- elbow -----
    const elbow = angle(u.clone().negate(), f); // angle inside the joint: 180 = straight
    if (elbow < 28) warn('elbow-flex', `arm ${key}: elbow folded to ${elbow.toFixed(0)}° (the forearm cannot fold flatter than about 30) at ${at}`);
    if (elbow > 60 && elbow < 165) {
      // Which way the forearm leaves the upper arm tells how far the upper arm is rotated.
      const b = f.clone().addScaledVector(u, -f.dot(u)).normalize();
      if (uUp < -0.5 && b.dot(chest.front) < -0.35 && b.dot(chestOut) > -0.3) warn('arm-twist', `arm ${key}: with the arm by the side the forearm bends backward and outward at ${at}`);
      else if (uOut > 0.6 && b.dot(chest.front) < -0.55) warn('arm-twist', `arm ${key}: with the arm out to the side the forearm bends backward at ${at}`);
      else if (uFwd > 0.6 && b.dot(chest.up) < -0.6) warn('arm-twist', `arm ${key}: with the arm in front the forearm bends toward the feet side (elbow turned over) at ${at}`);
      else if (uUp > 0.6 && b.dot(chestOut) > 0.6) warn('arm-twist', `arm ${key}: with the arm overhead the forearm bends away from the head at ${at}`);
    }

    // ----- wrist (only when the hand direction is set by the pose) -----
    let handFwd = pick('handFwd');
    let handPalm = pick('handPalm') ?? [0, -1, 0];
    if (pick('thumbTo')) {
      // The hand is square to the handle and follows the forearm (see human.js).
      const to = V(pick('thumbTo')).normalize();
      const fwd = f.clone().addScaledVector(to, -f.dot(to)).normalize();
      const b = ((pick('bend') ?? 0) * Math.PI) / 180;
      const p = fwd.clone().cross(to).multiplyScalar(s);
      handFwd = fwd.multiplyScalar(Math.cos(b)).addScaledVector(p, -Math.sin(b)).toArray();
      handPalm = V(handFwd).cross(to).multiplyScalar(s).toArray();
    }
    if (handFwd) {
      const hf = V(handFwd).normalize();
      const palm = V(handPalm);
      palm.addScaledVector(hf, -palm.dot(hf)).normalize();
      const bend = angle(f, hf);
      if (bend > 20) {
        // The wrist bends about an axis square to the forearm and the fingers. If the palm
        // faces along that axis the bend is sideways; otherwise the palm facing the same
        // way as the forearm points means the hand is bent back (as when leaning on it).
        const axis = f.clone().cross(hf).normalize();
        if (Math.abs(palm.dot(axis)) > 0.7) {
          if (bend > 45) warn('wrist-side', `hand ${key}: wrist bent ${bend.toFixed(0)}° sideways (limit 40) at ${at}`);
        } else if (palm.dot(f) < 0) {
          if (bend > 80) warn('wrist-flex', `hand ${key}: wrist bent ${bend.toFixed(0)}° toward the palm (limit 80) at ${at}`);
        } else if (bend > 97) warn('wrist-ext', `hand ${key}: wrist bent back ${bend.toFixed(0)}° (limit 95) at ${at}`);
      }
      // Forearm rotation: with the elbow bent, the palm can face anywhere from fully up to
      // fully down but cannot turn past either.
      if (elbow < 120 && bend < 60) {
        const hinge = u.clone().cross(f).normalize();
        const natural = hinge.clone().multiplyScalar(s); // palm facing the midline, thumb up
        const p = palm.clone().addScaledVector(f, -palm.dot(f));
        if (p.lengthSq() > 0.5 && p.normalize().dot(natural) < -0.6) warn('forearm-twist', `hand ${key}: palm turned ${angle(p, natural).toFixed(0)}° from the neutral thumb-up position (limit about 125, forearm plus shoulder) at ${at}`);
      }
    }

    // ----- hip: where the thigh points, in the pelvis frame -----
    const hip = pts['hip' + key];
    const K = pts['kn' + key];
    const A = pts['an' + key];
    const th = K.clone().sub(hip).normalize();
    const shin = A.clone().sub(K).normalize();
    const thOut = th.dot(out);
    const thFwd = th.dot(front);
    const thDown = -th.dot(up);
    const flex = deg(Math.atan2(thFwd, thDown)); // + in front of the body, - behind
    if (flex > 150) warn('hip-flex', `leg ${key}: thigh ${flex.toFixed(0)}° in front of the torso line (limit 150: hip plus lower back, which this figure cannot bend) at ${at}`);
    if (flex < -38) warn('hip-ext', `leg ${key}: thigh ${(-flex).toFixed(0)}° behind the torso line (limit 35) at ${at}`);
    if (thOut > 0.84) warn('hip-abd', `leg ${key}: thigh ${deg(Math.asin(Math.min(1, thOut))).toFixed(0)}° out to the side (limit 55) at ${at}`);
    if (thOut < -0.58) warn('hip-add', `leg ${key}: thigh ${deg(Math.asin(Math.min(1, -thOut))).toFixed(0)}° across the midline (limit 35) at ${at}`);

    // ----- knee -----
    const knee = angle(th.clone().negate(), shin); // 180 = straight
    if (knee < 22) warn('knee-flex', `leg ${key}: knee folded to ${knee.toFixed(0)}° (the heel cannot pass the back of the thigh) at ${at}`);
    if (knee < 165) {
      const n = th.clone().cross(shin).normalize();
      // A knee only bends one way. How far the bend plane is turned from straight ahead is
      // how far the whole leg is rotated at the hip.
      if (n.dot(right) < -0.25) warn('knee-back', `leg ${key}: knee bends the wrong way (or the leg is rotated more than a hip allows) at ${at}`);
    }

    // ----- ankle -----
    const toe = V(pick('toe')).normalize();
    const ankle = angle(shin.clone().negate(), toe); // 90 = foot square to the shin
    if (ankle < 45) warn('ankle-up', `foot ${key}: toes pulled ${(90 - ankle).toFixed(0)}° toward the shin (limit 45) at ${at}`);
    if (ankle > 165) warn('ankle-down', `foot ${key}: foot pointed ${(ankle - 90).toFixed(0)}° (limit 75) at ${at}`);

    // ----- limbs through the body -----
    const inTorso = (p) => {
      const d = p.clone().sub(pts.pelvis);
      const y = d.dot(up);
      if (y < 0.04 || y > 0.47) return false;
      return (d.dot(right) / 0.14) ** 2 + (d.dot(front) / 0.085) ** 2 < 1;
    };
    const foreMid = E.clone().lerp(H, 0.5);
    if (inTorso(H)) warn('hand-in-body', `arm ${key}: hand is inside the torso at ${at}`);
    else if (inTorso(foreMid) || inTorso(E)) warn('arm-in-body', `arm ${key}: forearm or elbow is inside the torso at ${at}`);
    if (H.distanceTo(pts.head) < 0.075 || foreMid.distanceTo(pts.head) < 0.075) warn('hand-in-head', `arm ${key}: hand or forearm is inside the head at ${at}`);
    const o = key === 'A' ? 'B' : 'A';
    if (segDist(A, pts['hip' + o], pts['kn' + o]) < 0.045 || segDist(A, pts['kn' + o], pts['an' + o]) < 0.03) warn('leg-in-leg', `leg ${key}: ankle passes through the other leg at ${at}`);
    if (segDist(K, pts['hip' + o], pts['kn' + o]) < 0.05) warn('leg-in-leg', `leg ${key}: knee passes through the other thigh at ${at}`);
    if (inTorso(K)) warn('knee-in-body', `leg ${key}: knee is inside the torso at ${at}`);
  }
}

let problems = 0;
let failed = 0;
for (const [name, anim] of Object.entries(anims)) {
  if (only && !only.includes(name)) continue;
  if (typeof anim.pose !== 'function') continue;
  const allowed = anim.anatomyOk ?? [];
  const found = new Map(); // code -> first message, count
  for (const t of TIMES) {
    let pose;
    try {
      pose = anim.pose(t);
    } catch {
      continue; // check-poses.mjs reports poses that throw
    }
    checkPose(pose, t, (code, text) => {
      if (allowed.includes(code)) return;
      const k = `${code}|${text.replace(/ at t=.*$/, '').replace(/\d+°/g, '#')}`;
      const cur = found.get(k);
      if (cur) cur.times.push(t);
      else found.set(k, { code, text, times: [t] });
    });
  }
  if (found.size) {
    failed++;
    console.log(`✗ ${name}`);
    for (const { code, text, times } of found.values()) console.log(`   - [${code}] ${text}${times.length > 1 ? ` (and at ${times.length - 1} more times, last t=${times.at(-1)})` : ''}`);
  } else if (!quiet) console.log(`✓ ${name}`);
  problems += found.size;
}
console.log(`\n${Object.keys(anims).length} animations, ${failed} with problems, ${problems} problem(s)`);
process.exitCode = problems ? 1 : 0;
