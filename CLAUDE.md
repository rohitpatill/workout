# Forge: working rules

## Commits and pushes

- Make logical commits: one commit per feature or fix, each with its own clear message.
  When several features are built in one go, do not put them all into a single commit.
  Stage and commit each one separately (its code, its checks, its styles).
- Each commit should leave the app working: `npm run check` and `npx vite build` pass.
- Work on a local feature branch cut from `main`.
- Pushing `main` deploys to production (Vercel). Ask before merging into `main` or
  pushing; once the go-ahead is given, push all the logical commits together.

## Plans

- Never change a custom plan or the original built-in plan, not even one weight.
  New generator features apply only to plans built from onboarding.

## Secrets

- Never put a secret key or the Google client secret in the repo or in chat.
  Credentials go in `.env.local` (git-ignored) or the provider's dashboard.
