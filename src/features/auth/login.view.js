// The welcome page: what someone sees before signing in, including anyone who follows a
// shared workout card to the site.
import { signIn } from './auth.js';
import { EXERCISES } from '../exercise/exercises.js';
import { ICON } from '../../shared/ui.js';

const GOOGLE = `<svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.5l6.7-6.7C35.6 2.4 30.2 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.8 6.1C12.3 13.600 17.700 9.5 24 9.5z"/><path fill="#4285F4" d="M46.500 24.500c0-1.600-.1-3.100-.4-4.500H24v9h12.700c-.6 3-2.300 5.500-4.800 7.200l7.500 5.800c4.400-4.100 7.100-10.100 7.100-17.500z"/><path fill="#FBBC05" d="M10.400 28.700c-.5-1.500-.8-3.100-.8-4.700s.3-3.200.8-4.700l-7.800-6.100C1 16.500 0 20.100 0 24s1 7.500 2.600 10.800l7.800-6.100z"/><path fill="#34A853" d="M24 48c6.200 0 11.500-2.100 15.300-5.600l-7.500-5.800c-2.100 1.400-4.700 2.200-7.800 2.200-6.300 0-11.700-4.100-13.600-9.800l-7.800 6.100C6.500 42.600 14.600 48 24 48z"/></svg>`;

// The demo played on the page: a movement that reads clearly at a small size.
const DEMO = 'lat-pulldown';
const POINTS = [
  [ICON.workout, 'A plan built around you', 'Your goal, your equipment, your schedule and any injuries.'],
  [ICON.play, 'Every exercise as a 3D demo', 'See the movement from any angle, with the working muscles lit up.'],
  [ICON.diet, 'Food that fits the plan', 'Meals with calories and protein worked out for your goal.'],
  [ICON.progress, 'Progress you can see', 'New bests, a muscle map, a calendar of every day you trained.'],
];

export function loginView(root) {
  root.innerHTML = `
    <div class="login">
      <div class="eyebrow">Forge · free workout and diet tracker</div>
      <h1>Start your journey</h1>
      <p class="muted">A workout and diet plan made for you, and a clear way to follow it.</p>
      <div class="viewer welcome-demo"><div class="canvas" role="img" aria-label="3D demo of a lat pulldown"></div></div>
      <button class="btn google" data-a="google">${GOOGLE}<span>Continue with Google</span></button>
      <p class="small muted" id="login-msg" role="status">Sign in, ask for access, and you are in as soon as it is approved.</p>
      <ul class="points">
        ${POINTS.map(([icon, title, text]) => `<li>${icon}<span><b>${title}</b><span class="small muted">${text}</span></span></li>`).join('')}
      </ul>
    </div>`;

  // The 3D engine is large, so the page and its button appear first and the demo follows.
  let viewer = null;
  let closed = false;
  const demo = EXERCISES[DEMO];
  if (demo) {
    import('../viewer3d/viewer.js')
      .then(({ createViewer }) => {
        if (!closed) viewer = createViewer(root.querySelector('.welcome-demo .canvas'), demo.anim, { highlight: demo.hl });
      })
      .catch(() => root.querySelector('.welcome-demo')?.remove());
  }

  root.onclick = async (e) => {
    const btn = e.target.closest('[data-a="google"]');
    if (!btn) return;
    btn.disabled = true;
    const { error } = await signIn();
    if (error) {
      btn.disabled = false;
      root.querySelector('#login-msg').textContent = `Sign-in could not start: ${error.message}`;
    }
  };
  return () => {
    closed = true;
    viewer?.dispose();
    root.onclick = null;
  };
}
