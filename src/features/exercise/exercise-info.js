// What the screens show for an exercise. A few entries in exercises.js were written for
// the original, hand-made plan and speak to one person's back history. Anyone not following
// that plan sees the general wording below instead; everything else is shared.
import { followingOriginalPlan } from '../workout/plans.api.js';
import { EXERCISES } from './exercises.js';

const GENERAL = {
  rdl: {
    name: 'Romanian deadlift',
    back: 'Keep the bar against your legs and your back flat the whole way. Start light, and stop at once for sharp pain or anything travelling into the leg.',
  },
  'chest-supported-row': { back: 'The pad carries your upper body, so your lower back does almost no work.' },
  plank: { back: 'This builds the trunk stiffness that protects the lower back. A shorter, perfect hold beats a long sagging one.' },
  'leg-press': { back: 'Depth matters: the moment your hips tuck under and lift off the pad, your lower back takes the load. Keep it shallower than you think.' },
  'pallof-press': { back: 'This teaches your core to resist twisting, which protects the lower back.' },
  'bulgarian-split-squat': { back: 'Hard leg work with very little load on the spine.' },
  'back-extension': { back: 'Slow and controlled, bodyweight first. Over-arching at the top is the mistake to avoid.' },
};

export function exerciseInfo(id) {
  const ex = EXERCISES[id];
  if (!ex || followingOriginalPlan() || !GENERAL[id]) return ex;
  return { ...ex, ...GENERAL[id] };
}

export const backNoteTitle = () => (followingOriginalPlan() ? 'For your back' : 'Lower back care');
