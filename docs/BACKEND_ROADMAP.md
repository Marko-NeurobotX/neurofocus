# Backend roadmap (phase 2)

The frontend already talks to persistence through one interface,
`NeuroFocusRepository` (`src/data/repository.ts`). Phase 2 adds a second
implementation that calls an API, then swaps it in `src/data/store.ts`. Screens,
hooks and business logic should not need to change.

## Guiding constraints
- **Privacy first.** Users must be able to keep using the app with local-only
  storage. Sync is opt-in. Export and deletion stay one click away.
- **No health claims, no sensitive inference.** We store what the user logged,
  nothing derived about their health. Under GDPR, and under Montenegro's
  personal data protection law (which follows GDPR), journal notes may still
  count as sensitive. Encrypt them at rest and keep them out of logs.
- **Small team.** Prefer a managed Postgres plus a thin typed API over
  microservices.

## Suggested stack
- Next.js Route Handlers (or a small separate Node service) with TypeScript.
- PostgreSQL (e.g. Neon or Supabase) with Drizzle or Prisma.
- Auth: email magic link or passkeys (Auth.js or Supabase Auth). No social
  login needed at first.
- Validation: Zod schemas generated from, or checked against, `src/domain/types.ts`.

## Data model (maps 1:1 to domain types)
| Table | Columns (key ones) | Notes |
| --- | --- | --- |
| `users` | id, email, created_at, deleted_at | |
| `profiles` | user_id, name, goals text[], onboarded_at | |
| `preferences` | user_id, theme, motion, text_size, high_contrast, locale, show_demo, default_focus_minutes | Also kept locally for no-flash theming |
| `focus_sessions` | id, user_id, goal, planned_minutes, started_at, ended_at, focused_seconds, status, rating | client-generated ids (idempotent writes) |
| `distractions` | id, user_id, session_id null, kind, trigger, at, offset_seconds, outcome, intensity, note_encrypted | |
| `exercise_results` | id, user_id, session_id, exercise_id, variant, level, params jsonb, config_key, seed, started_at, completed_at, duration_ms, interruptions, metrics jsonb, primary_metric, accuracy, median_rt_ms | schema v2; index on (user_id, config_key, completed_at) |
| `exercise_trials` | result_id, index, block, condition, stimulus, expected, response, correct, rt_ms, outcome, anticipation, level | lets the server re-score sessions |
| `program_runs` | id, user_id, program_id, started_at, steps jsonb, completed jsonb, completed_at, abandoned_at | |

Demo data never goes to the server. It stays a client fixture.

## API surface (already stubbed in `src/data/adapters/http.ts`)
```
GET    /api/v1/me                 -> AppData (user records only)
PUT    /api/v1/me/profile
PUT    /api/v1/me/preferences
POST   /api/v1/sessions
POST   /api/v1/distractions       (batch, used when saving a focus session)
DELETE /api/v1/distractions/:id
POST   /api/v1/exercise-results     (result + trials in one transaction)
PUT    /api/v1/program-runs/:id
DELETE /api/v1/me                 (account + data deletion)
GET    /api/v1/me/export          (same JSON format as the client export)
```

## Milestones
1. **Contract.** Zod schemas for every domain type; a contract test that the
   localStorage adapter and the HTTP adapter round-trip identical `AppData`.
2. **Auth and accounts.** Magic-link sign-in; settings gain "Uključi
   sinhronizaciju" (Turn on sync). Local-only mode stays the default.
3. **Persistence.** Tables, migrations, endpoints, and rate limiting on writes.
4. **First sync.** On sign-in, upload local records (ids are already unique).
   Afterwards, writes go to the API optimistically, with an offline queue in
   IndexedDB.
5. **Deletion and export** on the server, with an audit of what is stored.
6. **Server-side aggregates** (optional). Today all stats are computed on the
   client from raw records, which is fine at our data sizes.
7. **Later.** Notifications at session end, an English locale, and optional
   AI-written reflections. These would need an explicit consent screen and
   must avoid any diagnostic language.

## Frontend changes needed
- `src/data/store.ts`: choose the repository by sync state; surface load and
  save errors (the store already writes optimistically, so only an error
  channel is missing).
- Add `loading` and `error` states to `useAppState` consumers. Skeletons
  already exist for the initial load.
- Onboarding: add an optional sign-in step after "Privatnost".
