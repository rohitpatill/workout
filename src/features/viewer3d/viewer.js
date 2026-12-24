// 3D exercise viewer: one renderer per mounted viewer, disposed when the screen changes.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Mannequin, PropPool } from './rig.js';
import { Human, loadHuman } from './human.js';
import { figureChoice } from './figure-setting.js';
import { ANIMS } from './poses.js';
import { ctx as propCtx } from './props.js';

const BG = 0x12151b;
const rad = (d) => (d * Math.PI) / 180;
const ease = (x) => x * x * (3 - 2 * x);

// Rubber gym flooring: dark speckled tiles with faint seams.
function floorTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#23272f';
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 2600; i++) {
    const v = 28 + Math.random() * 46;
    g.fillStyle = `rgba(${v + 8},${v + 12},${v + 22},${0.25 + Math.random() * 0.4})`;
    g.fillRect(Math.random() * 512, Math.random() * 512, 1 + Math.random() * 1.6, 1 + Math.random() * 1.6);
  }
  g.strokeStyle = 'rgba(8,9,12,0.9)';
  g.lineWidth = 3;
  g.strokeRect(0, 0, 512, 512);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function setupRenderer(renderer) {
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.92;
}

// Finger angles at t, blended between the moments they were worked out for.
const FIT_STEPS = 10;
export function fitAt(fits, t) {
  if (!fits) return null;
  const x = Math.min(1, Math.max(0, t)) * FIT_STEPS;
  const i = Math.min(FIT_STEPS - 1, Math.floor(x));
  const out = {};
  for (const side of ['l', 'r']) {
    const a = fits[i][side];
    const b = fits[i + 1][side] ?? a;
    if (!a) continue;
    out[side] = {};
    for (const f of Object.keys(a)) out[side][f] = a[f].map((v, j) => v + ((b[f]?.[j] ?? v) - v) * (x - i));
  }
  return out;
}

function buildStage(renderer) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(BG);
  scene.fog = new THREE.Fog(BG, 7, 15);

  // Soft studio reflections for the metal and skin, plus a key light that casts the shadow.
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();
  scene.environment = env;
  scene.environmentIntensity = 0.55;

  const key = new THREE.DirectionalLight(0xfff1e0, 2.3);
  key.position.set(2.5, 5, 3);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.left = key.shadow.camera.bottom = -2.4;
  key.shadow.camera.right = key.shadow.camera.top = 2.4;
  key.shadow.camera.near = 1;
  key.shadow.camera.far = 12;
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.02;
  key.shadow.radius = 5;
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x8fb4ff, 1.3);
  rim.position.set(-3.5, 3, -3);
  scene.add(rim);
  scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x1a1c22, 0.35));

  const floorGeo = new THREE.CircleGeometry(8, 64);
  const floorMap = floorTexture();
  const floorMat = new THREE.MeshStandardMaterial({ map: floorMap, roughness: 0.92, metalness: 0 });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.002;
  floor.receiveShadow = true;
  scene.add(floor);

  const stage = new THREE.Group();
  const props = new PropPool();
  stage.add(props.group);
  scene.add(stage);

  const state = { man: null, heat: {} };
  const setFigure = (man) => {
    if (state.man) stage.remove(state.man.group);
    state.man = man;
    stage.add(man.group);
    man.setHeat(state.heat);
  };
  // Levels per muscle region, 0 to 1.
  const setHeat = (levels) => {
    state.heat = levels;
    state.man?.setHeat(levels);
  };
  const setHighlight = (keys) => setHeat(Object.fromEntries(keys.map((k) => [k, 1])));
  const apply = (anim, t, fit = fitAt(anim.fits?.[state.man?.t?.kind], t)) => {
    if (!state.man) return;
    const pose = anim.pose(t);
    const r = pose.gRot ?? [0, 0, 0];
    const p = pose.gPos ?? [0, 0, 0];
    stage.rotation.set(rad(r[0]), rad(r[1]), rad(r[2]));
    stage.position.set(p[0], p[1], p[2]);
    const pts = state.man.update(pose, fit);
    // Each animation remembers its cables' shortest lengths so weight stacks rise correctly.
    propCtx.mins = anim.cableMins ??= {};
    const specs = anim.props ? anim.props(pts, t) : [];
    props.update(specs);
    state.last = { pose, specs };
    return pts;
  };
  // Run through the whole movement once so those shortest lengths are known up front, and
  // work out how the fingers close on what they hold. The result is kept per figure.
  const prime = (anim) => {
    const kind = state.man?.t?.kind;
    if (!state.man || (anim.primed && (!kind || anim.fits?.[kind]))) return;
    const fits = [];
    for (let i = 0; i <= FIT_STEPS; i++) {
      apply(anim, i / FIT_STEPS, null);
      if (kind) fits.push(state.man.fitHands(state.last.pose, state.last.specs));
    }
    if (kind) (anim.fits ??= {})[kind] = fits;
    anim.primed = true;
  };
  const toWorld = (v) => {
    stage.updateMatrixWorld();
    return stage.localToWorld(v.clone());
  };
  const dispose = () => {
    state.man?.dispose();
    props.dispose();
    floorGeo.dispose();
    floorMat.dispose();
    floorMap.dispose();
    env.dispose();
  };
  return { scene, apply, prime, dispose, setFigure, setHighlight, setHeat, toWorld, ready: () => !!state.man };
}

// Realistic figure if the model loads, the simple mannequin if it does not.
async function loadFigure() {
  try {
    return new Human(await loadHuman(sheetFigure ?? figureChoice()));
  } catch (err) {
    console.warn('Human model failed to load, using the simple mannequin.', err);
    return new Mannequin();
  }
}

function frame(camera, anim, aspect) {
  const look = anim.look ?? [0, 0.8, 0];
  const cam = anim.cam ?? [2.5, 1.4, 2.9];
  // Narrow (portrait) canvases need the camera further back to keep the figure in frame.
  const k = (anim.dist ?? 1) * (aspect < 1 ? 1 / Math.max(aspect, 0.6) : 1) * 0.98;
  camera.position.set(look[0] + (cam[0] - look[0]) * k, look[1] + (cam[1] - look[1]) * k, look[2] + (cam[2] - look[2]) * k);
  camera.lookAt(look[0], look[1], look[2]);
  return look;
}

// Lift (0 -> 1), short hold, slower lowering (1 -> 0), short rest.
const CYCLE = { up: 1.2, hold: 0.35, down: 1.8, rest: 0.35 };
function phaseAt(time) {
  const total = CYCLE.up + CYCLE.hold + CYCLE.down + CYCLE.rest;
  let x = time % total;
  if (x < CYCLE.up) return { t: ease(x / CYCLE.up), phase: 0 };
  x -= CYCLE.up;
  if (x < CYCLE.hold) return { t: 1, phase: 0 };
  x -= CYCLE.hold;
  if (x < CYCLE.down) return { t: 1 - ease(x / CYCLE.down), phase: 1 };
  return { t: 0, phase: 1 };
}

// Runs step(now) for each frame while the viewer is on screen, and draws only when step says
// something changed. Nothing runs while it is scrolled out of view, and never more than about
// 60 times a second, whatever the screen's own rate. Returns { wake, stop }.
function drawLoop(renderer, container, step, draw) {
  let changed = true;
  let last = -Infinity;
  const frame = (now) => {
    if (now - last < 14) return;
    last = now;
    if (step() || changed) draw();
    changed = false;
  };
  let seen = true;
  const io = new IntersectionObserver(([e]) => {
    if (e.isIntersecting === seen) return;
    seen = e.isIntersecting;
    changed = true;
    renderer.setAnimationLoop(seen ? frame : null);
  });
  io.observe(container);
  renderer.setAnimationLoop(frame);
  return {
    wake: () => (changed = true),
    stop() {
      io.disconnect();
      renderer.setAnimationLoop(null);
    },
  };
}

// Phones may take the 3D memory away while the app is in the background. onLost is called
// once the person is looking again, so the owner can build the viewer anew.
function watchLoss(canvas, onLost) {
  let lost = false;
  const back = () => {
    if (!lost || document.visibilityState !== 'visible') return;
    lost = false;
    onLost?.();
  };
  const gone = () => {
    lost = true;
    setTimeout(back, 0);
  };
  canvas.addEventListener('webglcontextlost', gone);
  document.addEventListener('visibilitychange', back);
  return () => {
    canvas.removeEventListener('webglcontextlost', gone);
    document.removeEventListener('visibilitychange', back);
  };
}

// Gives the graphics memory back at once instead of whenever the browser gets round to it.
function release(renderer) {
  renderer.dispose();
  renderer.forceContextLoss();
  renderer.domElement.remove();
}

let sheetFigure = null;
const setFigureForSheet = (kind) => {
  sheetFigure = kind;
};

const NOOP = { hasGrip: () => false, dispose() {}, setPlaying() {}, setSpeed() {}, resetView() {}, setView() {}, zoom() {}, setFull() {} };

export function createViewer(container, animKey, { highlight = [], onPhase, onLost } = {}) {
  const anim = ANIMS[animKey];
  if (!anim) return NOOP;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true });
  } catch {
    container.innerHTML = '<div class="viewer-fallback">3D preview is not available on this device.</div>';
    return NOOP;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  setupRenderer(renderer);
  container.appendChild(renderer.domElement);

  const stage = buildStage(renderer);
  stage.setHighlight(highlight);
  let disposed = false;
  loadFigure().then((man) => {
    if (disposed) return;
    stage.setFigure(man);
    stage.prime(anim);
    drawnTime = -1;
  });

  const camera = new THREE.PerspectiveCamera(34, 1, 0.05, 50);
  const canvas = renderer.domElement;
  // Inline, the page must stay scrollable: the mouse wheel and vertical swipes scroll the
  // page, sideways swipes rotate the figure. In full view every gesture goes to the figure.
  let full = false;
  const wheelGuard = (e) => {
    if (!full) e.stopImmediatePropagation();
  };
  canvas.addEventListener('wheel', wheelGuard); // registered before OrbitControls on purpose
  const controls = new OrbitControls(camera, canvas);
  canvas.style.touchAction = 'pan-y';
  controls.addEventListener('change', () => loop?.wake());
  controls.enableDamping = true;
  controls.enablePan = false;
  controls.minDistance = 0.45;
  controls.maxDistance = 9;
  controls.maxPolarAngle = Math.PI / 2 - 0.03;

  const resetView = () => {
    const look = frame(camera, anim, container.clientWidth / Math.max(container.clientHeight, 1));
    controls.target.set(look[0], look[1], look[2]);
    controls.update();
  };
  // Preset angles around the exercise's own focus point, at its default distance.
  // 'grip' is a close-up that stays on the hands as they move.
  let follow = null;
  const setView = (name) => {
    follow = name === 'grip' ? { at: null } : null;
    resetView();
    if (follow) return;
    if (name === 'default') return;
    const t = controls.target;
    const d = camera.position.distanceTo(t);
    const dir = { front: [0, 0.12, 1], side: [1, 0.12, 0], back: [0, 0.12, -1], top: [0.001, 1, 0.12] }[name];
    const n = Math.hypot(...dir);
    camera.position.set(t.x + (dir[0] / n) * d, t.y + (dir[1] / n) * d, t.z + (dir[2] / n) * d);
    controls.update();
  };
  const followHands = (pts) => {
    if (!follow || !pts) return;
    const a = stage.toWorld(pts.haA);
    const b = stage.toWorld(pts.haB);
    // Both hands when they work together, otherwise the near one.
    const at = a.distanceTo(b) < 0.4 ? a.add(b).multiplyScalar(0.5) : a;
    if (!follow.at) camera.position.copy(at).add(new THREE.Vector3(0.45, 0.24, 0.78));
    else camera.position.add(at).sub(follow.at);
    controls.target.copy(at);
    follow.at = at.clone();
  };
  const zoom = (factor) => {
    const t = controls.target;
    const d = Math.min(controls.maxDistance, Math.max(controls.minDistance, camera.position.distanceTo(t) * factor));
    camera.position.sub(t).setLength(d).add(t);
    controls.update();
  };
  let loop = null;
  const resize = () => {
    const w = container.clientWidth;
    const h = container.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    loop?.wake();
  };
  resize();
  resetView();
  const ro = new ResizeObserver(resize);
  ro.observe(container);

  const timer = new THREE.Timer();
  timer.connect(document);
  let time = 0;
  let playing = true;
  let speed = 1;
  let lastPhase = -1;
  let drawnTime = -1;

  const step = () => {
    timer.update();
    // After a stretch out of view the clock carries on from where it stopped.
    if (playing && stage.ready()) time += Math.min(timer.getDelta(), 0.1) * speed;
    const moved = time !== drawnTime || follow?.at === null;
    drawnTime = time;
    if (!moved) return controls.update();
    let t;
    let phase = 0;
    if (anim.loop) {
      t = (time / anim.loop) % 1;
    } else if (anim.hold) {
      t = 0.5 + 0.5 * Math.sin(time * 1.6);
    } else {
      ({ t, phase } = phaseAt(time));
    }
    if (phase !== lastPhase) {
      lastPhase = phase;
      onPhase?.(phase);
    }
    followHands(stage.apply(anim, t));
    controls.update();
    return true;
  };
  loop = drawLoop(renderer, container, step, () => renderer.render(stage.scene, camera));
  const unwatch = watchLoss(canvas, onLost);

  return {
    // Whether the exercise has something in the hands (known once the figure has loaded).
    hasGrip: () => Object.values(anim.fits ?? {}).some((f) => f.some((x) => x.l || x.r)),
    setPlaying(v) {
      playing = v;
    },
    setSpeed(v) {
      speed = v;
    },
    resetView,
    setView(name) {
      setView(name);
      loop.wake();
    },
    zoom(factor) {
      zoom(factor);
      loop.wake();
    },
    setFull(v) {
      full = v;
      canvas.style.touchAction = v ? 'none' : 'pan-y';
    },
    dispose() {
      disposed = true;
      canvas.removeEventListener('wheel', wheelGuard);
      loop.stop();
      unwatch();
      ro.disconnect();
      timer.dispose();
      controls.dispose();
      stage.dispose();
      release(renderer);
    },
  };
}

// A relaxed standing pose with the arms held a little away from the body, so the chest,
// the sides and the arms can all be seen.
const STANDING = {
  look: [0, 0.93, 0],
  cam: [0, 1.0, 3.45],
  pose: () => ({ pelvis: [0, 0.95, 0], hand: [0.4, 0.95, 0.03], elbow: [0.6, -0.2, -1], curl: 0.15 }),
};

/**
 * The figure standing still, coloured by how much each muscle region was worked
 * (levels 0 to 1). Swipe sideways to turn it; it also turns slowly by itself until touched.
 */
export function createBodyMap(container, levels = {}, { onLost } = {}) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true });
  } catch {
    container.innerHTML = '<div class="viewer-fallback">3D view is not available on this device.</div>';
    return { setHeat() {}, setView() {}, dispose() {} };
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  setupRenderer(renderer);
  container.appendChild(renderer.domElement);
  const stage = buildStage(renderer);
  stage.setHeat(levels);
  let disposed = false;
  loadFigure().then((man) => {
    if (disposed) return;
    stage.setFigure(man);
    loop?.wake();
  });

  const camera = new THREE.PerspectiveCamera(34, 1, 0.05, 50);
  const canvas = renderer.domElement;
  const stopWheel = (e) => e.stopImmediatePropagation(); // the wheel scrolls the page
  canvas.addEventListener('wheel', stopWheel);
  const controls = new OrbitControls(camera, canvas);
  canvas.style.touchAction = 'pan-y';
  controls.addEventListener('change', () => loop?.wake());
  controls.enableDamping = true;
  controls.enablePan = false;
  controls.enableZoom = false;
  controls.autoRotate = !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  controls.autoRotateSpeed = 1.6;
  controls.addEventListener('start', () => (controls.autoRotate = false));

  const place = (side = 1) => {
    const look = frame(camera, STANDING, container.clientWidth / Math.max(container.clientHeight, 1));
    if (side < 0) camera.position.z = -camera.position.z;
    controls.target.set(look[0], look[1], look[2]);
    // Keep the camera at its own height: the figure only turns.
    controls.minPolarAngle = controls.maxPolarAngle = Math.acos((camera.position.y - look[1]) / camera.position.distanceTo(controls.target));
    controls.update();
  };
  let loop = null;
  const resize = () => {
    const w = container.clientWidth;
    const h = container.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    loop?.wake();
  };
  resize();
  place();
  const ro = new ResizeObserver(resize);
  ro.observe(container);
  loop = drawLoop(
    renderer,
    container,
    () => controls.update(),
    () => {
      stage.apply(STANDING, 0);
      renderer.render(stage.scene, camera);
    },
  );
  const unwatch = watchLoss(canvas, onLost);

  return {
    setHeat(next) {
      stage.setHeat(next);
      loop.wake();
    },
    /** 'front' or 'back'. Stops the slow turn. */
    setView(name) {
      controls.autoRotate = false;
      place(name === 'back' ? -1 : 1);
      loop.wake();
    },
    dispose() {
      disposed = true;
      canvas.removeEventListener('wheel', stopWheel);
      loop.stop();
      unwatch();
      ro.disconnect();
      controls.dispose();
      stage.dispose();
      release(renderer);
    },
  };
}

// Renders still frames of animations for the #/debug contact sheet. view can override the
// camera: { cam: [x,y,z], look: [x,y,z] | 'hand', fov }.
export async function renderSheet(keys, size = 260, times = null, view = {}) {
  if (view.figure) setFigureForSheet(view.figure);
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(size, size);
  setupRenderer(renderer);
  const stage = buildStage(renderer);
  stage.setFigure(await loadFigure());
  const camera = new THREE.PerspectiveCamera(view.fov ?? 34, 1, 0.05, 50);
  const out = [];
  for (const key of keys) {
    const anim = ANIMS[key];
    stage.prime(anim);
    stage.setHighlight(view.hl ?? []);
    const shots = [];
    for (const t of times ?? (anim.loop ? [0.1, 0.6] : [0, 1])) {
      const pts = stage.apply(anim, t);
      if (view.cam || view.look) {
        let look = view.look ?? anim.look ?? [0, 0.8, 0];
        if (look === 'hand' && pts) {
          const h = stage.toWorld(pts.haA);
          look = [h.x, h.y, h.z];
        }
        const cam = view.cam ?? anim.cam ?? [2.5, 1.4, 2.9];
        const rel = view.look === 'hand';
        camera.position.set(rel ? look[0] + cam[0] : cam[0], rel ? look[1] + cam[1] : cam[1], rel ? look[2] + cam[2] : cam[2]);
        camera.lookAt(look[0], look[1], look[2]);
      } else frame(camera, anim, 1);
      renderer.render(stage.scene, camera);
      shots.push(renderer.domElement.toDataURL('image/jpeg', 0.9));
    }
    out.push({ key, shots });
  }
  stage.dispose();
  release(renderer);
  return out;
}
