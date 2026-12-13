# Forge

A phone-first workout and diet tracker with animated 3D exercise demos and per-user accounts.

- **Today**: the day's workout, meals, water and morning weight at a glance
- **Workout**: a 6-day split (Sunday off) with a warm-up and exercise list for each day
- **Exercise screen**: a realistic 3D figure performing the movement with the working muscles highlighted, step-by-step instructions, mistakes to avoid, a set logger with suggested weights and a rest timer
- **Diet**: five meals with amounts, calories and protein, and a daily checklist
- **Progress**: weight and waist log, trend chart, weekly workout count, backup export and import
- **Accounts**: Google sign-in, an AI and safety notice, and admin-approved access

The plans are generated with AI and are not written or reviewed by a certified trainer or doctor. This is not medical advice.

## Run it

Requires Node.js 20 or later.

```bash
npm install
npm run dev         # http://localhost:5180, with sign-in if .env.local is filled in
npm run dev:local   # http://localhost:5181, no sign-in, single local user
npm run build       # production build in dist/
npm run check       # runs the plan and diet generators over thousands of profiles
```

To use it on a phone, connect the phone to the same Wi-Fi and open the "Network" address printed in the terminal.

## Accounts and backend

The backend is [Supabase](https://supabase.com): Google sign-in plus a Postgres database. There is no custom server; all app logic runs in the browser.

1. Copy `.env.example` to `.env.local` and fill in the project URL and publishable key.
2. Apply the files in `supabase/migrations/` to the project, in order.
3. In Supabase, enable the Google sign-in provider and add the site address to the allowed redirect URLs.

Access flow: sign in with Google, accept the notice, request access, and wait for an admin to approve. Once approved, a user answers the onboarding questions; those answers are private to them (admins cannot read them). Every rule is enforced by the database (row level security and checked functions); the app only reflects it. Admins are listed in the database and manage people from the Progress tab.

Without `.env.local` the app runs as a single local user with no sign-in.

## Data

Everything a person records (sets, meals, water, body measurements) is written to the browser's `localStorage` first, so the app works with no connection. With accounts on, `shared/sync.js` uploads changes to the account in the background and downloads changes made on other devices. A day is one record; if two devices change the same day, the last one to upload wins. Without accounts the data stays on the device; Export on the Progress tab makes a backup.

## Project structure

```
src/
  app/                 shell: start-up, routing, access gate, styles
    main.js
    routes.js          every screen is registered here
  features/            one folder per feature; a feature owns its screens, data and logic
    auth/              sign-in, profile, notice, access screens
    admin/             people and access management
    onboarding/        questionnaire (goal, schedule, equipment, injuries, food)
    today/
    plans/             saved plans list and the plan builder
    generator/         builds a workout plan and a diet from the profile answers, by fixed rules
    workout/           current plan, plan storage, starting weights, weight suggestions
    exercise/          exercise screen, instructions and tags; later batches in exercise/library/
    diet/
    progress/
    viewer3d/          3D figure, equipment, animations (downloaded on demand)
  shared/              used by several features
    cloud.js           the only file that knows about Supabase
    store.js           local data layer (the app reads and writes here first)
    sync.js            background sync between the local store and the account
    timer.js, ui.js
supabase/migrations/   database schema and rules
public/models/         the human model (see Credits)
```

Conventions:

- A screen is a file named `*.view.js` exporting `(root, params, query) => cleanup`.
- Features import from `shared/` and from another feature's public files, never from `app/`.
- Only `shared/cloud.js` creates the backend client; only `shared/store.js` touches `localStorage`.
- Open `#/debug` to see a contact sheet of every 3D animation.
- Adding exercises is described in `docs/authoring-exercises.md`; `node scripts/check-poses.mjs <file>` checks an animation file.

## Credits

The human figure is the "Superhero Male" base character from the Universal Base Characters kit by [Quaternius](https://quaternius.com), released under CC0 1.0. See `public/models/LICENSE.txt`.

## Tech

Vite, vanilla JavaScript, three.js and Supabase.
