// Checks that hands really hold what they are shown holding, on the actual 3D figures:
// fingers touch the object, nothing passes through it, the palm is against it, and one
// hand does not pass through the other.
//
//   node scripts/check-hands.mjs [--only name,name] [--figure male|female] [--quiet]
//
// An animation can declare a known exception: `handsOk: ['palm']`, with a comment.
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

globalThis.self ??= globalThis; // the loader expects a browser's global name
const at = (f) => new URL(`../src/features/viewer3d/${f}`, import.meta.url).href;
const { ANIMS } = await import(at('poses.js'));
const { FIGURES, Human, prepare } = await import(at('human.js'));
const { solidsNear } = await import(at('hand-fit.js'));
const { ctx } = await import(at('props.js'));

const args = process.argv.slice(2);
const only = args.includes('--only') ? args[args.indexOf('--only') + 1].split(',') : null;
const figures = args.includes('--figure') ? [args[args.indexOf('--figure') + 1]] : Object.keys(FIGURES);
const quiet = args.includes('--quiet');
const TIMES = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1];
const FINGERS = ['index', 'middle', 'ring', 'pinky'];
const mm = (m) => `${(m * 1000).toFixed(0)} mm`;

async function figure(kind) {
  const file = readFileSync(new URL(`../public/models/${FIGURES[kind].model}`, import.meta.url));
  const gltf = await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.length), '');
  const template = prepare(gltf, null, FIGURES[kind]);
  template.kind = kind;
  return new Human(template);
}

// Joint positions of every finger as posed, straight from the figure's bones.
function chains(man, sfx) {
  const p = (n) => man.b[n].getWorldPosition(new THREE.Vector3());
  return Object.fromEntries([...FINGERS, 'thumb'].map((f) => [f, [1, 2, 3, 4].map((j) => p(j < 4 ? `${f}_0${j}_${sfx}` : `${f}_04_leaf_${sfx}`))]));
}
const along = (a, b) => [0.25, 0.5, 0.75, 1].map((u) => a.clone().lerp(b, u));

let problems = 0;
let holding = 0;
const names = Object.keys(ANIMS).filter((n) => !only || only.includes(n));
for (const kind of figures) {
  const man = await figure(kind);
  const k = man.t.dims.hand;
  for (const name of names) {
    const anim = ANIMS[name];
    const allowed = anim.handsOk ?? [];
    const found = new Map();
    const warn = (code, text, size, t) => {
      if (allowed.includes(code)) return;
      const cur = found.get(code + text);
      if (!cur || size > cur.size) found.set(code + text, { code, text, size, t });
    };
    let held = false;
    ctx.mins = {};
    for (const t of TIMES) {
      const pose = anim.pose(t);
      const pts = man.update(pose);
      const specs = anim.props ? anim.props(pts, t) : [];
      const fit = man.fitHands(pose, specs);
      man.update(pose, fit);
      man.group.updateMatrixWorld(true);
      const both = {};
      for (const [key, sfx] of [['A', 'l'], ['B', 'r']]) {
        const c = (both[sfx] = chains(man, sfx));
        if (!fit[sfx]) continue;
        const dist = solidsNear(specs, man.grip[key].p);
        if (!dist) continue;
        held = true;
        const cup = (pose['hold' + key] ?? pose.hold) === 'cup';
        let touching = 0;
        for (const f of FINGERS) {
          let near = Infinity;
          for (let j = 0; j < 3; j++) for (const q of along(c[f][j], c[f][j + 1])) near = Math.min(near, dist(q) - [0.0105, 0.0095, 0.0078][j] * k);
          if (near < 0.005) touching++;
          if (near < -0.005) warn('through', `${f} finger of hand ${key} passes through the equipment`, -near, t);
        }
        if (!cup) for (const f of FINGERS) if (fit[sfx][f] && fit[sfx][f][0] + fit[sfx][f][1] + fit[sfx][f][2] < 0.9) warn('straight', `${f} finger of hand ${key} is blocked and stays straight`, 0, t);
        if (touching < 3) warn('loose', `hand ${key}: only ${touching} of 4 fingers touch what it holds`, 0, t);
        let thumb = Infinity;
        for (let j = 1; j < 3; j++) for (const q of along(c.thumb[j], c.thumb[j + 1])) thumb = Math.min(thumb, dist(q) - 0.009 * k);
        if (thumb < -0.009) warn('thumb', `thumb of hand ${key} passes through the equipment`, -thumb, t);
        if (thumb > (cup ? 0.03 : 0.02)) warn('thumb-off', `thumb of hand ${key} is off the equipment`, thumb, t);
        // The palm surface, 27 mm under the bone line at the middle of the hand.
        const wrist = man.b[`hand_${sfx}`].getWorldPosition(new THREE.Vector3());
        const knuckle = c.middle[0];
        const palm = wrist.lerp(knuckle, 0.75).addScaledVector(pts['palm' + key], (cup ? 0.027 : 0.018) * k);
        const gap = dist(palm);
        if (gap > 0.022) warn('palm', `hand ${key}: the palm is away from what it holds`, gap, t);
        if (gap < (cup ? -0.012 : -0.02)) warn('palm-in', `hand ${key}: the palm is inside the equipment`, -gap, t);
      }
      // One hand through the other.
      let clash = 0;
      for (const f of FINGERS) for (const g of FINGERS) for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (const p of along(both.l[f][i], both.l[f][i + 1])) for (const q of along(both.r[g][j], both.r[g][j + 1])) clash = Math.max(clash, 0.016 * k - p.distanceTo(q));
      if (clash > 0.006) warn('clash', 'the fingers of the two hands pass through each other', clash, t);
    }
    if (held && kind === figures[0]) holding++;
    if (found.size) {
      console.log(`✗ ${name} (${kind})`);
      for (const { code, text, size, t } of found.values()) console.log(`   - [${code}] ${text}${size ? ` by ${mm(size)}` : ''} at t=${t}`);
      problems += found.size;
    } else if (!quiet && held) console.log(`✓ ${name} (${kind})`);
  }
}
console.log(`\n${names.length} animations, ${holding} with something in the hands, ${problems} problem(s)`);
process.exitCode = problems ? 1 : 0;
