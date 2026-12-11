# NeuroFocus

A calm, private web app for structured focus sessions, short attention
exercises and healthier digital habits. It works fully in the browser without
an account. An optional account (Django backend in
[`../neurofocus-backend`](../neurofocus-backend)) stores the same records on a
server so they follow the user across devices. There is no AI.

> NeuroFocus is not a medical tool. It does not diagnose or treat attention
> disorders, and exercise scores describe performance on that exercise only.

UI language: Montenegrin (Latin script). The codebase is prepared for English.

## Accounts and sync with the Django backend (current)

| Signed out (default) | Signed in |
| --- | --- |
| Records live in `localStorage`, exactly as before. | The app store reads and writes through the Django API instead. |
| Works with no server at all. If `/api` is unreachable, the account screen says so and everything else carries on locally. | Authentication is Django's HttpOnly session cookie plus CSRF. No token is ever stored in `localStorage`. |

- **Switching.** `src/data/auth.ts` checks the session once per page load (`GET /api/v1/me/`) and points the store at either the `LocalStorageRepository` or the HTTP repository (`src/data/adapters/http.ts`). `useRepository()` in `src/data/store.ts` waits for queued writes before switching.
- **No flash of local data.** A hint key, `neurofocus:auth-hint`, holds only `"signed-in"`: no id, email or token. While it is set, the store waits for the session check instead of showing local data first.
- **Upload is opt-in.** After sign-in, the account screen offers to upload records made in this browser. Demo records are never uploaded, and the local copy is never changed or deleted. Client UUIDs make the upload safe to repeat. The server re-scores results of all 12 exercises (task version 1), including results migrated from schema v2.
- **Account screen (`/account`).** Login, registration, upload, password change, sign-out (local data comes back), and account deletion (with password).
- **Forgotten password (`/account/reset`).** "Zaboravljena lozinka?" under the login form asks for an email and always shows the same answer, whether or not the account exists. The emailed link opens the same page with `uid` and `token`; it works once and for a limited time. In development, Django writes the email to `../neurofocus-backend/var/emails/`.
- **Settings.** "Delete all data" clears the server records and keeps the account.
- **Copy.** Text that says "stays on this device" switches to account wording while signed in.
- **Account analytics.**
  - **Insights** has one source of numbers. Signed in and online, it shows only the "Analitika naloga" section computed by Django; the device-only charts are hidden so that two different totals never appear side by side. Offline, as a guest, or with "Ovaj uređaj" selected, it shows the device data with a label saying so. Server analytics are computed by Django: activity per day or week; a paginated exercise history filtered by exercise, difficulty and configuration, with verification labels; a trend inside exactly one configuration and task version, which explains when fewer than 2 comparable results exist; and distraction timing.
  - **The dashboard** shows account totals from `analytics/overview/`. Urges resisted are shown once, in Balance, not also as a dashboard tile.
  - **Verification labels:** Provjereno na serveru, Sačuvano bez nezavisne provjere, Neslaganje pri provjeri, Čeka slanje, Nije poslato. Each explains that verification is a technical scoring check, not a judgement.
  - **Faster start:** the app loads `me/state/` (results without trials); "Izvezi" in Settings downloads the complete `me/export/`.
  - **Research consent** (account page) is a separate, explicit opt-in and is not needed to use the app. The page shows the full Montenegrin text and its version; agreeing requires ticking "Pročitao/la sam tekst". Consent can be withdrawn at any time, and every decision is listed with its date. When a new text version is published, earlier consent no longer counts until the user confirms again. Consent from before versioning was never carried over automatically.
- **Outages and expired sessions.** Records that cannot reach Django are queued in IndexedDB for the signed-in account and sent exactly once when the same account is confirmed again. A server outage or an expired session never silently turns the user into a guest. See [docs/SYNC.md](docs/SYNC.md) for write states, error categories, account states and the outbox.

Running with the backend:

```bash
# in ../neurofocus-backend (see its README): migrate, then
.venv/bin/python manage.py runserver 8000
# here: next.config.ts rewrites /api/* to http://127.0.0.1:8000 (override with NEUROFOCUS_API_ORIGIN)
npm run dev
E2E_BACKEND=1 E2E_PORT=3000 npx playwright test e2e/account.spec.ts   # full account flow, creates and deletes a test account
E2E_BACKEND=1 E2E_PORT=3000 npx playwright test e2e/exercises-backend.spec.ts   # all 12 exercises in the browser → Django → admin (about 10 min)
```

## Visual redesign "Laboratorija"

Brighter identity on white surfaces:
- one interactive blue, and four category colours (attention yellow, memory
  violet, control coral, speed mint), each with an emblem
- Bricolage Grotesque titles over Onest body text
- light theme by default

Design tokens, component rules, the page-by-page plan and the stimulus-colour
review are in [docs/DESIGN.md §9](docs/DESIGN.md). Before/after screenshots
are in [docs/redesign](docs/redesign/README.md).

Main UX changes:
- **Dashboard order:** exercise → programme → focus → progress.
- **User-only statistics** on the dashboard and in Balance. Insights has an
  exclusive switch between "Moji podaci" (my data) and "Primjer" (demo).
- **Library:** category filter, the four core exercises featured, and tiles
  that separate category from difficulty.
- **Exercise screens:** Start reachable at once on phones; instructions,
  history and science in tabs.
- **Results:** outcome breakdowns and zero-based charts.
- **Focus:** a distraction-free shell while a session runs.
- **Settings:** section cards and an "U pripremi" (in preparation) account
  area, plus reusable auth components previewed at `/account`. They are
  disabled and not in the navigation.

Contracts, scoring, timing, stimuli (frozen `--stim-*` tokens), persistence
and migrations are unchanged.

## Stabilisation: reliable data before Django

**Data protection** (`src/data/adapters/local-storage.ts`, `src/data/store.ts`):
- Unreadable or malformed stored data is never overwritten.
  - The app enters a recovery state and blocks writes.
  - The raw text can be downloaded.
  - "Počni sa praznim podacima" (start with empty data) first copies it to
    `neurofocus:corrupt:<timestamp>`.
- Quota-exceeded and blocked-storage errors surface as typed `PersistError`s
  (`src/data/errors.ts`) and are announced by a global notice.
- Store actions resolve to `WriteResult`. Success is shown only after a write
  is confirmed. On failure, memory is re-synced from storage and the screen
  keeps the user's input for a retry. A failed exercise result offers "Sačuvaj
  ponovo" (save again) and a JSON download.
- Writes are queued in order and expose `pendingWrites`.
- Writes are record-level patches. Every write re-reads storage, and other
  tabs reload on the `storage` event, including the running focus timer.
- Migrations copy data; old keys (`neurofocus:data:v1`, `…:v2`) are never
  deleted automatically.

**Result contract v3** (`src/domain/types.ts`):
- UUID ids.
- `taskVersion`.
- `difficulty.options`.
- Structured `stimulusData` per trial.
- `responseMode` with one outcome vocabulary per mode.
- `scored` flag, and `accuracy` = correct ÷ scored trials everywhere.
- Optional `context`: timezone, offset, locale, dominant input, viewport,
  device pixel ratio, reduced motion, user agent, app version.
- `validateExerciseResult()` in `src/data/validate.ts` is the future
  POST contract.
- Golden snapshots (`tests/scoring-golden.test.ts`, 124 cases) pin all scores.
  The only deliberate change: recall tasks' top-level `accuracy`, which moved
  from item-level to trial-level; item accuracy stays in
  `metrics.itemAccuracy`.

## Phase 2: cognitive training

Phase 2 turned three demo games into a library of **12 exercises in 4
categories**. Every exercise is based on a documented paradigm, has
parameter-based difficulty levels, and stores trial-level results. The
scientific specification is [docs/research-framework.md](docs/research-framework.md),
with 32 references, all DOIs verified against Crossref.

| Category | Exercise | Evidence class | Levels |
| --- | --- | --- | --- |
| Pažnja (attention) | Stroop (congruent/incongruent/neutral, 3–6 colours, optional 2 s deadline) | established | B/I/A/adaptive |
| | Vizuelna pretraga (feature vs conjunction, set size, search slope) | established | B/I/A/adaptive |
| | Održana pažnja (SART, 54–225 digits) | established | B/I/A |
| Memorija (memory) | Memorijska mreža (Corsi forward / reverse / pattern, 3×3–5×5, speed option) | established / inspired | B/I/A/adaptive |
| | N-back (position or symbol, 1–3-back, hits/misses/false alarms) | established | B/I/A/adaptive |
| | Pamćenje niza (symbol span, serial-position and order/item errors) | inspired | B/I/A/adaptive |
| Kontrola (control) | Go/No-Go (shapes or letters, 60–85 % go) | established | B/I/A/adaptive |
| | Promjena zadatka (parity/magnitude, AABB or cued, 800–100 ms preparation) | established | B/I/A/adaptive |
| | Flanker (arrows, spacing 1.0–0.1 em, 5–7 items) | established | B/I/A/adaptive |
| Brzina (speed and flexibility) | Uparivanje simbola (60 s same/different, 1–4 symbols) | inspired | B/I/A/adaptive |
| | Promjena pravila (card sorting inspired by the WCST, perseverative errors) | inspired | B/I/A |
| | Prepoznavanje obrazaca (generated matrices, 1–3 rules) | exploratory | B/I/A/adaptive |

B/I/A = beginner / intermediate / advanced.

**The exercise journey:** overview → what the exercise involves → instructions →
difficulty, variant and options (with an explanation of each level and the
adaptive rule) → optional practice round with feedback (not saved) → run →
result. The result screen shows the primary metric, a plain-language
interpretation, a breakdown by condition, the adaptive trajectory, a detail
grid, a history chart **for the same configuration only**, timing caveats and
DOI references.

**Programmes:** Dnevni fokus, Memorija i kontrola, Priprema za dubok rad (ends
with a 25-minute focus session) and Balansirana rutina (rotates daily). There
are no streaks or badges; a programme completes at most once a day and then
suggests rest.

**Nauka (`/science`):** principles (paradigm vs benefit, weak transfer, not
clinical, same-configuration comparison only, browser timing limits),
per-exercise explanations, and the full bibliography grouped by role.

**Accessibility:**
- Stimulus colours come from the Okabe–Ito palette.
- A global "Uzorci umjesto boja" (patterns instead of colours) setting swaps
  colour for fill patterns wherever colour is incidental to the task. Stroop
  says it can't, and points to Flanker.
- Every exercise works with the keyboard, and buttons register on pointer-down
  for touch timing.
- Reduced motion is respected.

**How measurement works:**
- Each session is generated from a stored seed, so it can be reproduced.
- Stimulus onset is stamped from the first animation frame after commit,
  using `performance.now()`.
- Statistics use the median of correct responses; anticipations under 150 ms
  are excluded.
- Hiding the tab or pausing discards the trial in progress and repeats it.
  Interruptions are counted.
- Results are never pooled across configurations (`configKey`).

**Known limitations:**
- Browser and device latency adds tens of milliseconds of noise, so absolute
  reaction times aren't lab-grade; differences within a session are more
  trustworthy.
- Sessions are short, which makes slopes and switch costs noisy.
- Nothing is normed, and Pattern Recognition is not validated.
- With patterns on, a few pattern pairs (stripes vs dense hatching) are less
  distinct than the colours they replace.
- English copy for the exercises is still missing.

## Deploying on Vercel

Set `NEUROFOCUS_API_ORIGIN` to the backend's public `https://` address in the Vercel project settings; `/api/*` is then proxied there at the same origin, so session cookies stay first-party. The build stops if the variable is missing. `/admin/` and `/static/` are proxied as well (to `NEUROFOCUS_ADMIN_ORIGIN`, default the API origin), so the Django admin is reachable through the same site. The backend side (CSRF trusted origins, no-store API responses, accounts for reviewers) is described in `neurofocus-backend/docs/VERCEL_I_VLASTITI_SERVER.md`.

## University presentation

The defence materials (slides, narration, recording storyboard, technical reference, Q&A, submission template and real screenshots with the synthetic demo dataset) are in [docs/university-presentation/](docs/university-presentation/README.md).

## Run it

```bash
npm install
npm run dev        # http://localhost:3000
npm run lint
npm run typecheck
npm test           # Vitest: 267 tests (engines, golden scoring snapshots, storage failures, contracts, migrations, API client, accounts, upload)
npm run e2e        # Playwright: 56 test runs (desktop and mobile projects) incl. visual QA (needs `npx playwright install chromium` once);
                   # e2e/account.spec.ts, sync.spec.ts, analytics.spec.ts, password-reset.spec.ts and exercises-backend.spec.ts run only with E2E_BACKEND=1 and the Django backend on :8000
                   # if a dev server is already running: E2E_PORT=3000 npm run e2e
npm run build
```

Requires Node 20+. Stack: Next.js 16 (App Router, Cache Components), React 19,
TypeScript, Tailwind CSS 4, Lucide, Recharts, Vitest.

## What works, what is demo, what is planned

### Functional (real, persisted locally)
| Area | What you can do |
| --- | --- |
| Welcome and onboarding | 4-step flow covering what NeuroFocus is and isn't, goals plus an optional name (with validation), privacy explanation, and a demo-data toggle. Can be re-run. |
| Dashboard | Greeting by time of day, quick start (goal and duration) that launches the timer, today's attention lines, this week's metrics and chart, exercise shortcuts, recent activity. |
| Deep Focus | Timestamp-based timer that survives reloads, background tabs and navigation. Pause, resume, reset (with confirmation), and finish early. Distraction logging with 10 trigger categories and an optional note. Keyboard: Space pauses or resumes, D logs a distraction. Live countdown in the tab title. Summary with longest stretch, attention line and an optional rating, then save or discard. A pill in the app shell shows a running session on every screen. |
| Cognitive training | Library plus three playable exercises with instructions and result screens: **Memory Grid** (spatial span, 2 lives), **Stroop** (24 trials, congruent and incongruent reaction times, interference), **Go/No-Go** (40 trials, 25% no-go, commission and omission errors, reaction time). Results are compared only with your own previous attempts. |
| Digital Balance | Urge log (trigger, intensity 1–5, outcome, note) with inline validation, today's summary, 7-day insights (top trigger, peak time of day, resisted %), a time-of-day chart, and a journal with delete. Interruptions from focus sessions appear in the journal too. |
| Progress and insights | 7/14/30-day range, focus minutes chart with a table view, trigger breakdown with internal/external split, per-exercise trend lines, session history drawn as attention lines. |
| Settings | Theme (system/light/dark, no flash on load), reduced motion (system/reduce/on), larger text, high contrast, default focus duration, name and goals, demo toggle, JSON export, delete-all with confirmation. |

### Demo data (clearly labelled)
`src/data/fixtures/demo.ts` generates a deterministic 30-day history ending
**yesterday**, so "today" always shows only your own records. Demo records
carry `source: "demo"` and are never written to storage. Wherever they appear
they are marked in a way that doesn't rely on colour alone: hatched bars,
hollow chart points, dashed "Demo" tags, and a notice with an in-place
"Sakrij demo podatke" (Hide demo data) control. You can turn them off in
onboarding, in Settings, or from any notice.

### Planned (not built in phase 1)
- English translation. The dictionary structure and fallback exist; the
  selector shows English as "U pripremi" (in preparation).
- Password reset by email and paginated history. See [docs/BACKEND_ROADMAP.md](docs/BACKEND_ROADMAP.md).
- Notifications or sounds when a session ends, a break timer, and longer exercise programmes.
- English translation of exercise content, and per-exercise CVD alternatives
  for Stroop beyond the warning.

## Architecture

```
src/
  app/                     Routes only (thin server components that render screens)
    (app)/                 Shell layout: sidebar / bottom nav + active-session pill
  components/
    ui/                    Primitives: Button, Segmented, Switch, Field, Dialog, misc
    attention/             Signature visuals: AttentionRing, AttentionLine
    charts/                Recharts (lazy-loaded) + HTML charts, legends
    shell/ welcome/ onboarding/ dashboard/ focus/ training/ balance/ insights/ settings/
  domain/                  Types (the backend contract) and catalogs (ids, presets)
  lib/                     Pure business logic, unit-tested
    focus/timer.ts         Focus state machine (wall-clock based)
    exercises/*.ts         Trial generation and scoring
    stats.ts dates.ts      Aggregations and date helpers
  data/
    repository.ts          NeuroFocusRepository interface: the persistence seam
    adapters/local-storage.ts   Phase 1 implementation (versioned key, try/catch)
    adapters/http.ts       Phase 2 stub with the planned endpoint map
    store.ts               External store (useSyncExternalStore), optimistic writes
    active-focus.ts        Persisted in-progress session
    focus-actions.ts       Start/pause/log/finish/save commands
    hooks.ts               useAppState, useRecords (merges demo), useMessages, useNow
    fixtures/demo.ts       Seeded demo history
  i18n/
    messages/me.ts         Source dictionary (typed, with plural rules)
    messages/en.ts         Partial English, falls back to Montenegrin
tests/                     Vitest unit tests
docs/DESIGN.md             Design exploration, chosen direction, tokens
docs/BACKEND_ROADMAP.md    Phase 2 plan
```

Principles: screens never touch `localStorage` directly. Business logic is
pure and tested. Every user-facing string goes through the dictionary. Domain
types are the API contract.

## Quality checks run for this phase
- `npm run lint`: clean. `npm run typecheck`: clean. `npm test`: 21 tests pass.
  `npm run build`: all 12 routes prerendered as static pages.
- Browser checks at 375, 768 and 1280px in light and dark: onboarding, a full
  focus session (start, distraction via shortcut, pause, finish, rate, save),
  all three exercises played to the result screen, urge logging with
  validation, theme and contrast persistence, name save, and delete-all. No
  horizontal overflow on mobile.

## Quality checks run for phase 2
- `npm run lint` and `npm run typecheck`: clean.
- `npm test`: 45 tests pass. They simulate a participant for every exercise
  and check trial balance, seed reproducibility, scoring formulas, adaptive
  step rules, the Kessels span procedure, the staircase, and that sessions are
  pure (the same history yields the same next trial).
- `npm run e2e`: 13 tests pass in headless Chromium, desktop and Pixel 7:
  - the library structure and the programme lock
  - Flanker practice plus a full run, persisted with 30 trials
  - pause/resume, which counts the interruption and repeats the trial
  - hiding the tab, which pauses the exercise
  - Stroop timed `configKey` and balanced trials
  - Memory Grid span ending
  - Rule Shift perseveration scoring
  - all 32 Science DOIs and hash navigation
  - v1→v2 storage migration
  - patterns preference, reduced motion, and no mobile overflow
- `npm run build`: passes, and every exercise and programme route is
  prerendered.

## Skills used while building
Installed into `.claude/skills` and followed: Anthropic **frontend-design**,
**design-taste-frontend** (Taste), Vercel **web-design-guidelines** and
**vercel-react-best-practices**. Where Taste's defaults (perpetual motion,
Phosphor icons) conflicted with this brief, the brief won: motion is minimal and
icons are Lucide. UI/UX Pro Max and Playwright were not installed.
