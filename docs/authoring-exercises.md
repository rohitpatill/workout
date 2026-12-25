# Adding an exercise

An exercise has two parts, in two files:

1. **Data** in `src/features/exercise/library/<batch>.js`: name, instructions, starting weight, which body areas it loads, what it is for.
2. **Animation** in `src/features/viewer3d/animations/<batch>.js`: how the 3D figure moves and what equipment is drawn.

The exercise's `anim` field names its animation. Check your work with:

```bash
node scripts/check-poses.mjs src/features/viewer3d/animations/<batch>.js
```

The checker catches unreachable targets, body parts under the floor and crashing code. It cannot see whether the pose looks like the exercise, so think through each pose carefully.

A second checker makes sure the pose is one a human body can get into:

```bash
node scripts/check-anatomy.mjs src/features/viewer3d/animations/<batch>.js
```

It measures every joint at nine points of the movement against end-of-range limits: how far the upper arm goes behind or across the body, which way the elbow and knee fold, wrist bend and forearm rotation (when `handFwd` / `handPalm` are set), hip, ankle and neck angles, and hands or knees passing through the torso, head or other leg. The torso does not round forward, so a deep fold may need `anatomyOk: ['hip-flex']`; it bends sideways and twists only when the pose sets `side` or `twist`. If a rule is wrong for one exercise, list its code in the animation: `anatomyOk: ['wrist-ext']`, with a comment saying why. `npm run check:poses` runs both checkers, and the hand checker below, on every animation.

```bash
node scripts/check-hands.mjs --only <name>
```

It puts the pose on both 3D figures and checks that the hands really hold the equipment: fingers touch it, nothing passes through it, the palm is against it. People copy what they see, so a wrong grip can hurt them. Look up photos of the real grip first, then look at the hands close up. An exception is declared as `handsOk: ['clash']`, with a comment saying why.

## The figure

- Units are metres. **Y is up.** The floor is `y = 0`. The figure **faces +Z**. Side **A is +X, the figure's left**; side B is -X.
- Standing: hip joints at `y = 0.95` (the `pelvis` point is midway between them), shoulders at `y ≈ 1.43`, top of head `1.81`, ankle joints at `y = 0.086` when the sole is flat.
- Shoulders are `0.2` either side of centre, hips `0.11`.
- **Arm reach is 0.57** from shoulder to the centre of the palm. **Leg reach is 0.89** from hip to ankle. A target further away than that cannot be reached; closer and the elbow or knee bends.
- The torso is 0.5 long from `pelvis` to the shoulder line and does not bend, apart from `arch`, `side` and `twist`.

## A pose

`pose(t)` returns an object for `t` from 0 to 1. **`t = 0` is the start position and `t = 1` is the end of the effort** (the top of a press, the top of a squat's stand, the fully stretched position). The viewer plays 0 → 1, holds, then 1 → 0 more slowly.

| Field | Meaning |
|---|---|
| `pelvis: [x, y, z]` | Midpoint of the hip joints. Default `[0, 0.95, 0]`. |
| `lean` | Torso angle in degrees in the forward-back plane. `0` upright, `+90` horizontal face down, `-90` lying on the back with the head toward -Z. The shoulder line is at `pelvis + 0.5 * [0, cos(lean), sin(lean)]`. |
| `arch` | Small spine curve in metres, `-0.08` to `0.05` (cat-cow uses it). |
| `headLean` | Angle of the neck and head, same convention as `lean`. Defaults to `lean`. Use it to keep the head looking sensibly (for example `-90` to keep the head flat when the hips lift in a bridge). |
| `side`, `twist` | Bend the trunk sideways (degrees, positive toward side A, the figure's left; at most 35) and turn the chest against the hips (positive toward side A; at most 50). The hips stay put. Get the shoulders with `solve({ pelvis, lean, side, twist })` from `rig.js` (`.shA`, `.shB`), not with `sh()`. |
| `headSide`, `headTurn` | The same for the head, on top of what the trunk does. |
| `hand: [x, y, z]` | Where the centre of the palm goes. Given for side A and mirrored to B. |
| `elbow: [x, y, z]` | A direction (not a position) the elbow points toward. `[0, 0, -1]` = elbows back, `[1, 0, 0]` = elbows out to the side, `[0, -1, 0]` = elbows down. Mirrored. |
| `foot: [x, y, z]` | Where the **ankle joint** goes. Standing flat: `y = 0.086`. Mirrored. |
| `knee: [x, y, z]` | Direction the knee points. Standing and squatting: `[0.1, 0, 1]` (forward). Lying on the back with feet on the floor: `[0, 1, 0]`. |
| `toe: [x, y, z]` | Direction from ankle to toes. Default `[0, 0, 1]` (flat, forward). On the toes in a plank: `[0, -1, 0.35]`. |
| `grip` | Forearm rotation. `0` neutral (thumbs up / palms facing in), `1` palms turned toward the biceps (a normal curl), `-1` palms turned away (overhand). |
| `gripR` | Radius of the thing held, in metres. Dumbbell or bar `0.014`, rope `0.012`, thick bar `0.02`. |
| `curl` | Finger curl 0..1. Defaults to 1 (closed fist) or about 0.1 when `handFwd` is given. Use `0.2`-`0.4` for relaxed open hands. |
| `handFwd`, `handPalm` | Explicit directions for the fingers and for the palm. Needed whenever the hand is not simply in line with the forearm: hands flat on the floor are `handFwd: [0, 0, 1], handPalm: [0, -1, 0]` (spread `...ON_FLOOR`). |
| `thumbTo: [x, y, z]` | For a bar or handle whose direction is fixed: the way the thumb side points along it. The hand lines itself up with the handle and stays as straight on the forearm as it can. Spread `...OVERHAND` or `...UNDERHAND` for a bar across the body. Prefer this to `grip`, which does not line up with anything. |
| `bend` | With `thumbTo`: degrees the wrist is bent back (about 10 in a barbell press). |
| `hold: 'cup'` | An open hand shaped round something wide, such as a dumbbell head. For one dumbbell held in both hands spread `...cupHands(tilt, turn)`, use `hand.x = CUP_X`, and draw it with `cupDb(pts, tilt)`. |
| `gRot: [x, y, z]`, `gPos: [x, y, z]` | Rotate (degrees) and move the whole figure and its equipment. Side-lying poses are built standing and then rotated: `gRot: [0, 0, -70]` tips the figure onto its A side. |

When the hands hold something, the fingers close on it by themselves; `curl` only matters for empty hands.

Any field can be set for one side only by adding `A` or `B`: `handA`, `footB`, `kneeB`, `elbowA`, `toeB`, `handFwdA`, `curlB`. A one-sided value is used exactly as given (not mirrored).

### Rules that keep poses believable

- **Something must hold the body up.** Feet on the floor (`y = 0.086`), or hands, or the body resting on the floor, or a bench drawn in `props`.
- Lying on the back on the floor: `pelvis` at `y ≈ 0.12`, `lean: -90`. Face down: `y ≈ 0.12`, `lean: 90`.
- Hands on the floor: palm at `y ≈ 0.03`. Forearms on the floor (plank): hand at `y ≈ 0.04` in front of the elbow.
- Seated on a bench or chair: `pelvis` at `y ≈ 0.5`, feet `[0.18, 0.086, 0.42]`, `knee: [0, 1, 0.4]` (spread `...SEATED_FEET`).
- Keep targets within reach. For an arm, compute the shoulder with `sh(pelvis, lean)` and stay within 0.57 of it. For a leg, stay within 0.89 of `[0.11, pelvis.y, pelvis.z]`.
- When the body moves, move the hand and foot targets with it or the limbs will stretch. Build hand targets from the shoulder: `add(sh(pelvis, lean), [0.05, -0.55, 0])` is an arm hanging straight down.
- To keep the elbow fixed while the forearm moves (curls, pushdowns), use `armFK(shoulder, upperArmDirection, forearmDirection)`, which returns `{ hand, elbow }` to spread into the pose.

### Helpers (`pose-kit.js`)

`L(a, b, t)` blends two numbers or two points. `add(a, b, scale)` adds points. `rad(deg)`. `norm(v)`. `sh(pelvis, lean)` returns side A's shoulder. `armFK(S, upperDir, foreDir)`. `plankBody(chestHeight)` returns pelvis, lean and feet for a straight body on its toes. `allFours` is a hands-and-knees pose to spread. `ON_FLOOR`, `SEATED_FEET`. Cameras: `SIDE` (movement seen from the figure's left), `FRONT`, `QUARTER`.

`torsoDir(lean)`, `frontDir(lean)` and `chestOf(pelvis, lean)` come from `rig.js`.

## An animation entry

```js
squat: {
  cam: QUARTER,              // camera position
  look: [0, 0.7, 0],         // the point it looks at: aim at the middle of the movement
  dist: 1,                   // optional zoom-out factor, 1.1-1.3 for tall or wide setups
  hold: true,                // optional: a static hold (plank, stretch); pose still gets t for a slight breathing motion
  loop: 1.1,                 // optional instead: a continuous cycle in seconds (walking); t runs 0 -> 1 then restarts
  pose: (t) => ({ ... }),
  props: (pts, t) => [ ... ] // equipment; return [] for none
}
```

`props` receives the solved body points as `THREE.Vector3`s: `pts.haA`, `pts.haB` (palms), `pts.axA`, `pts.axB` (the axis of a handle held in that hand), `pts.elA`, `pts.shA`, `pts.wrA`, `pts.hipA`, `pts.knA`, `pts.anA`, `pts.toeA`, `pts.pelvis`, `pts.chest`, `pts.head` (and the same with `B`).

### Equipment helpers (`props.js`, imported as `P`)

Helpers marked *list* return an array and must be spread with `...`.

- `P.dbs(pts)` *list*: a dumbbell in each hand, lined up with the grip. `P.db(point, axis)` *list*: one dumbbell.
- `P.bar(pts, length, plateRadius)` *list*: a bar through both hands; `plateRadius` `0.225` for big plates, `0.11` small, `0` none.
- `P.bench(pelvis, lean, length)` *list*: a bench under a lying or reclined body (`lean -90` flat, `-40` incline).
- `P.seat(pelvis)` *list*, `P.pad(pelvis, lean)`: a seat, a back pad.
- `P.rbox(centre, [width, height, depth], tiltDegrees)`: an upholstered pad or a box to stand or sit on. `P.box(...)`: a hard-edged metal box. `P.tube(a, b, radius)`: a frame tube between two points. `P.cyl(a, b, radius, material)`.
- Materials: `'frame'`, `'metal'`, `'chrome'`, `'pad'`, `'rubber'`, `'weight'`.
- A chair or low box to put hands or feet on: `P.rbox([0, 0.22, z], [0.5, 0.44, 0.4], 0, 'rubber')` is a 44 cm high box whose top is at `y = 0.44`.
- A wall is not drawn; avoid exercises that need one, or use a box.

## Worked examples

```js
// Glute bridge: shoulders stay on the floor, hips rise.
gluteBridge: {
  cam: SIDE,
  look: [0, 0.3, 0],
  pose: (t) => {
    const lean = L(-90, -127, t);                                   // torso tilts as the hips lift
    const pelvis = add([0, 0.12, -0.5], torsoDir(lean), -0.5);      // shoulder line fixed at [0, 0.12, -0.5]
    return { pelvis, lean, headLean: -90, foot: [0.15, 0.086, 0.45], knee: [0, 1, 0], hand: [0.3, 0.04, 0.0], elbow: [1, 0, 0], ...ON_FLOOR };
  },
  props: () => [],
},

// Goblet squat: t = 0 is the bottom, t = 1 is standing.
gobletSquat: {
  cam: QUARTER,
  pose: (t) => {
    const pelvis = L([0, 0.5, -0.24], [0, 0.95, 0], t);
    const lean = L(26, 3, t);
    const c = chestOf(pelvis, lean);
    const hand = add(add(c, frontDir(lean), 0.18), torsoDir(lean), -0.01);   // close to the chest
    // The palms cup the top head of the dumbbell; the fingers never squeeze round the handle.
    return { pelvis, lean, headLean: lean * 0.3, foot: [0.2, 0.086, 0], knee: [0.4, 0, 1], toe: [0.3, 0, 1], hand: [CUP_X, hand[1], hand[2]], elbow: [0.2, -1, 0.1], ...cupHands() };
  },
  props: (pts) => cupDb(pts),
},

// Push-up: body straight on the toes, chest height 0.2 -> 0.6.
pushUp: {
  cam: SIDE,
  look: [0, 0.3, -0.6],
  pose: (t) => ({ ...plankBody(L(0.2, 0.6, t)), hand: [0.3, 0.03, 0], elbow: [0.6, 0.2, -1], ...ON_FLOOR }),
  props: () => [],
},

// Side plank: built standing, then the whole figure is tipped onto its A side.
sidePlank: {
  cam: FRONT,
  look: [0, 0.4, 0],
  hold: true,
  pose: (t) => {
    const arm = armFK([0.19, 1.45, 0], [0.94, -0.34, 0], [0, 0, 1]);
    return { gRot: [0, 0, -70], gPos: [-0.75, 0.03, 0], pelvis: [0.05 - 0.05 * t, 0.97, 0], footA: [0.04, 0.08, 0], footB: [-0.07, 0.08, 0],
      handA: arm.hand, elbowA: arm.elbow, handFwdA: [0, 0, 1], handPalmA: [0.94, -0.34, 0], handB: [-0.23, 0.98, 0.06], elbowB: [-0.3, 0, -1], curlB: 0.3 };
  },
  props: () => [],
},
```

More examples: `src/features/viewer3d/poses.js`.

## The data file

```js
export const BATCH = {
  exercises: {
    'bodyweight-squat': {
      name: 'Bodyweight squat',
      anim: 'bodyweightSquat',                 // key in the animation file
      hl: ['legs', 'glutes'],                  // highlight: chest, back, core, shoulders, arms, forearms, glutes, legs, calves
      muscles: 'Quads, glutes',
      equip: 'None',
      unit: 'reps',                            // 'kg' (default: weight and reps), 'reps' (bodyweight), 'sec' (timed hold), 'min'
      cue: ['Stand up', 'Sit down slowly'],    // shown while t goes 0 -> 1, then 1 -> 0
      steps: ['...', '...', '...', '...'],     // 3-4 plain sentences: setup first, then the movement
      avoid: ['...', '...'],                   // 2 common mistakes
      back: '...',                             // optional: one sentence on protecting the lower back, only if relevant
    },
  },
  loads: {
    'bodyweight-squat': { bw: true, note: 'Bodyweight. Too easy: slow the lowering to 3 seconds.' },
    // weighted: { kg: [low, high], per: 'each' | 'total' | 'stack', step: 1 }
    // sized for a 100 kg man returning to training; the app scales it per person
  },
  stress: {
    // body areas the exercise loads or puts at risk: lower_back, neck, shoulder, elbow, wrist, hip, knee, ankle
    'bodyweight-squat': ['knee', 'hip', 'ankle'],
  },
  traits: {
    // role: push, push_incline, fly, press_overhead, pull_down, row, delt_side, delt_rear, biceps, triceps,
    //       squat, single_leg, quad_iso, hamstring, hinge, glute, calf, core, mobility, stretch, cardio
    // needs: 'none' | 'dumbbells' | 'gym'.  supported: body held by the floor, a bench or a machine.
    // technical: needs practice to do safely (not given to beginners).
    'bodyweight-squat': { role: 'squat', needs: 'none', supported: false, technical: false },
  },
  groups: {
    // which picker group lists it: chest, back, shoulders, arms, legs, core, mobility, cardio
    legs: ['bodyweight-squat'],
  },
};
```

Writing rules: plain second-person sentences, no jargon, no claims of medical benefit, British or American spelling consistent with the existing entries (American). Instructions must be safe for a beginner.

## Health and body-size tags

`TAGGED` in `src/features/exercise/exercise-meta.js` lists how an exercise is done: `supine`, `prone`, `impact`, `intense`, `head_down`, `hang`, `belly_load`, `balance`, `body_lift`. The plan generator leaves out whole tags for a health condition, an older age or a high body weight (see `AVOID` and `limits()` in `generator/workout-generator.js`). **Add every new exercise to each tag that fits it**, or it will be offered to someone who should not get it. `npm run check` verifies the generator honours the tags; it cannot know a tag is missing.
