// Closes a hand around whatever it is holding. Each finger bends joint by joint, from the
// knuckle outward, until it touches the object, the way a real hand takes hold; so the
// same animation grips a thin bar, a dumbbell head or a rope correctly on either figure.
//
// The solids are the equipment specs an animation returns from props() (see props.js).
import * as THREE from 'three';

const Y = new THREE.Vector3(0, 1, 0);
const V = (a) => (a.isVector3 ? a.clone() : new THREE.Vector3(a[0], a[1], a[2]));
const HEX_FACE = Math.cos(Math.PI / 6);

/** A function giving the distance from a point to the surface (negative inside). */
function solid(spec) {
  if (spec.t === 'sph') {
    const c = V(spec.p);
    return { fn: (p) => p.distanceTo(c) - spec.r, c, reach: spec.r };
  }
  const q = new THREE.Quaternion();
  const p = new THREE.Vector3();
  if (spec.t === 'cyl' || spec.t === 'hex') {
    const a = V(spec.a);
    const b = V(spec.b);
    const c = a.clone().add(b).multiplyScalar(0.5);
    const half = a.distanceTo(b) / 2;
    q.setFromUnitVectors(Y, b.sub(a).normalize()).invert();
    const fn = (w) => {
      p.copy(w).sub(c).applyQuaternion(q);
      let side;
      if (spec.t === 'cyl') side = Math.hypot(p.x, p.z) - spec.r;
      else {
        // Six flat sides, with a corner pointing along local Z.
        side = -Infinity;
        for (let i = 0; i < 6; i++) {
          const g = Math.PI / 6 + (i * Math.PI) / 3;
          side = Math.max(side, p.x * Math.sin(g) + p.z * Math.cos(g));
        }
        side -= spec.r * HEX_FACE;
      }
      const end = Math.abs(p.y) - half;
      return Math.min(0, Math.max(side, end)) + Math.hypot(Math.max(0, side), Math.max(0, end));
    };
    return { fn, c, reach: Math.hypot(half, spec.r) };
  }
  const c = V(spec.p);
  const s = spec.s;
  q.setFromAxisAngle(new THREE.Vector3(1, 0, 0), ((spec.rx ?? 0) * Math.PI) / 180).invert();
  const fn = (w) => {
    p.copy(w).sub(c).applyQuaternion(q);
    const d = [Math.abs(p.x) - s[0] / 2, Math.abs(p.y) - s[1] / 2, Math.abs(p.z) - s[2] / 2];
    return Math.min(0, Math.max(...d)) + Math.hypot(...d.map((x) => Math.max(0, x)));
  };
  return { fn, c, reach: Math.hypot(...s) / 2 };
}

/** Distance function to the nearest of the specs lying within reach of a point. */
export function solidsNear(specs, centre, within = 0.22) {
  const near = specs.map(solid).filter((o) => o.c.distanceTo(centre) - o.reach < within);
  if (!near.length) return null;
  return (p) => near.reduce((m, o) => Math.min(m, o.fn(p)), Infinity);
}

const STEP = 0.035;
const tmp = new THREE.Vector3();

/**
 * Bends one chain of joints until it touches.
 *   place(angles) -> the world positions of the joints and the tip (one more than angles)
 *   dist(point)   -> distance to the object
 *   radii, max    -> thickness of each segment, and how far each joint can bend
 * Returns the angles, or null if the finger never reaches the object.
 */
export function closeChain({ place, dist, radii, max, start }) {
  const angles = [...start];
  const touches = (from) => {
    const pts = place(angles);
    for (let k = from; k < radii.length; k++)
      for (const u of [0.25, 0.5, 0.75, 1]) if (dist(tmp.lerpVectors(pts[k], pts[k + 1], u)) < radii[k]) return true;
    return false;
  };
  // A straight finger may start against something beyond the handle (the frame of a cable
  // handle, say). Bend it past that first, as a hand reaching in would.
  if (touches(0)) {
    while (angles[0] < 1.2 && touches(0)) angles[0] += STEP;
    if (angles[0] >= 1.2) angles.splice(0, angles.length, ...start);
  }
  let hit = false;
  for (let j = 0; j < angles.length; j++) {
    while (angles[j] < max[j]) {
      if (touches(j)) {
        hit = true;
        break;
      }
      angles[j] += STEP;
    }
  }
  return hit ? angles : null;
}
