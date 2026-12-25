# Forge: working rules

Forge is a phone-first workout and diet web app with 3D exercise demos (Vite, vanilla JS,
three.js, Supabase). It is live and used by real people.

## Where to find things

- `context/INDEX.md` (a local folder, not in git): the hand-over notes. Read the
  "CURRENT STATE" section of `context/01-state.md` before starting any work, and update the
  notes when something changes.
- `README.md`: what the app is and how to run it.
- `docs/authoring-exercises.md`: how exercises and their 3D demos are written.
- `supabase/migrations/`: every database change, in order.

## Commits and pushes

- Make logical commits: one commit per feature or fix, each with its own clear message.
  When several features are built in one go, do not put them all into a single commit.
  Stage and commit each one separately (its code, its checks, its styles).
- Each commit should leave the app working: `npm run check` and `npx vite build` pass.
- Work on a local feature branch cut from `main`.
- Pushing `main` deploys to production (Vercel). Ask before merging into `main` or
  pushing; once the go-ahead is given, push all the logical commits together.

## Before a commit

- `npm run check`, `npm run check:poses` and `npx vite build` must all pass.
- Anything visible is looked at in the running app first (`npm run dev:local`, port 5181).

## 3D demos

- Before judging or changing a demo, look the exercise up on the web and copy what real
  references show, down to how the weight is held. Do not fix from memory.
- People copy these demos, and a wrong grip has already hurt someone. Look at the hands close
  up, on both figures, and keep `scripts/check-hands.mjs` at 0 problems.

## Plans

- Never change a custom plan or the original built-in plan, not even one weight.
  New generator features apply only to plans built from onboarding.
- Plans people already have from onboarding do not change by themselves either: offer new
  content as an option they turn on, touching only that part. Do not raise
  `GENERATOR_VERSION` without asking, because that rebuilds their plans.

## Secrets

- Never put a secret key or the Google client secret in the repo or in chat.
  Credentials go in `.env.local` (git-ignored) or the provider's dashboard.
