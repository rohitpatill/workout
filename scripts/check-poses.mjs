// Numeric sanity check for animation files. It cannot judge how a pose looks; it catches
// the mistakes that numbers can show: targets the limbs cannot reach, body parts under the
// floor, a figure floating in the air, and equipment code that throws.
//
//   node scripts/check-poses.mjs src/features/viewer3d/animations/bodyweight.js
//
// Uses the simple stick solver (rig.js), whose limb lengths are within 2 cm of the model's.
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import * as THREE from 'three';

const { solve } = await import(new URL('../src/features/viewer3d/rig.js', import.meta.url).href);
const { ctx } = await import(new URL('../src/features/viewer3d/props.js', import.meta.url).href);

const file = process.argv[2];
if (!file) {
  console.error('usage: node scripts/check-poses.mjs <animation file>');
  process.exit(2);
}
const mod = await import(pathToFileURL(resolve(file)).href);
const anims = Object.assign({}, ...Object.values(mod).filter((v) => v && typeof v === 'object'));
const rad = (d) => (d * Math.PI) / 180;
const DEFAULT = { hand: [0.26, 0.9, 0.03], foot: [0.11, 0.07, 0] };
const mirror = (a) => [-a[0], a[1], a[2]];
const TYPES = ['cyl', 'hex', 'box', 'rbox', 'sph'];
let problems = 0;

for (const [name, anim] of Object.entries(anims)) {
  const notes = new Set();
  const warn = (text) => notes.add(text);
  if (typeof anim.pose !== 'function') {
    console.log(`✗ ${name}: no pose(t) function`);
    problems++;
    continue;
  }
  let lowestOverall = Infinity;
  ctx.mins = {};
  for (const t of [0, 0.25, 0.5, 0.75, 1]) {
    let pose;
    let pts;
    try {
      pose = anim.pose(t);
      pts = solve(pose);
      // Points the real figure adds that the stick solver does not have.
      for (const k of ['A', 'B']) {
        pts['ax' + k] = new THREE.Vector3(1, 0, 0);
        pts['palm' + k] = new THREE.Vector3(0, -1, 0);
        pts['wr' + k] = pts['ha' + k].clone();
      }
    } catch (err) {
      warn(`pose(${t}) throws: ${err.message}`);
      continue;
    }
    for (const [k, v] of Object.entries(pose)) {
      if (Array.isArray(v) && v.some((x) => typeof x !== 'number' || Number.isNaN(x))) warn(`pose field ${k} has a non-number at t=${t}`);
    }
    // Reach: how far the solved hand / ankle ends from where the pose asked it to be.
    for (const [key, s] of [['A', 1], ['B', -1]]) {
      const want = (field) => pose[field + key] ?? (s > 0 ? (pose[field] ?? DEFAULT[field]) : mirror(pose[field] ?? DEFAULT[field]));
      const handMiss = pts['ha' + key].distanceTo(new THREE.Vector3(...want('hand')));
      const footMiss = pts['an' + key].distanceTo(new THREE.Vector3(...want('foot')));
      if (handMiss > 0.04) warn(`hand ${key} cannot reach its target at t=${t} (short by ${(handMiss * 100).toFixed(0)} cm): move the target closer to the shoulder or move the body`);
      if (footMiss > 0.04) warn(`foot ${key} cannot reach its target at t=${t} (short by ${(footMiss * 100).toFixed(0)} cm): move the target closer to the hip or move the pelvis`);
    }
    // World positions, after the whole-figure rotation and offset.
    const r = pose.gRot ?? [0, 0, 0];
    const p = pose.gPos ?? [0, 0, 0];
    const m = new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(rad(r[0]), rad(r[1]), rad(r[2]))), new THREE.Vector3(1, 1, 1));
    let lowest = Infinity;
    for (const [k, v] of Object.entries(pts)) {
      if (/^(ax|palm)/.test(k)) continue;
      const y = v.clone().applyMatrix4(m).y;
      lowest = Math.min(lowest, y);
      if (y < -0.03) warn(`${k} is ${(-y * 100).toFixed(0)} cm below the floor at t=${t}`);
    }
    lowestOverall = Math.min(lowestOverall, lowest);
    if (pts.head.clone().applyMatrix4(m).y > 2.45) warn(`head is above 2.45 m at t=${t}`);
    if (anim.props) {
      try {
        const specs = anim.props(pts, t);
        if (!Array.isArray(specs)) warn('props() must return an array');
        else if (specs.some((x) => !x || !TYPES.includes(x.t))) warn('props() returned something that is not a spec (did you forget to spread a helper that returns a list?)');
      } catch (err) {
        warn(`props(${t}) throws: ${err.message}`);
      }
    }
  }
  if (lowestOverall > 0.2 && !anim.props) warn(`nothing is near the floor (lowest point ${lowestOverall.toFixed(2)} m) and there is no equipment holding the figure up`);
  if (!anim.cam || !anim.look) warn('set cam and look so the movement is framed well');
  console.log(`${notes.size ? '✗' : '✓'} ${name}${notes.size ? `\n   - ${[...notes].join('\n   - ')}` : ''}`);
  problems += notes.size;
}
console.log(`\n${Object.keys(anims).length} animations, ${problems} problem(s)`);
process.exitCode = problems ? 1 : 0;
