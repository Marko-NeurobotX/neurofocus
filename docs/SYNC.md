# Saving, connection loss and synchronisation

How a signed-in user's records reach Django, and what happens when the server cannot be reached or the session expires.

## Write states

Every write in the app store (`src/data/store.ts`) ends in exactly one of these states. The UI shows each one differently.

| State | Meaning | What the user sees |
| --- | --- | --- |
| saving | The request is in flight. | "Čuvanje…" |
| `{ ok: true, status: "saved" }` | Confirmed: by Django when signed in, by localStorage for guests. | The normal confirmation. |
| `{ ok: true, status: "queued" }` | Stored durably in IndexedDB, not yet confirmed by Django. | "sačuvan na ovom uređaju i čeka slanje", plus a "Čeka slanje" label. |
| `{ ok: false }` | Stored nowhere. The change is rolled back explicitly. | An error banner. The user's input stays on screen for a retry or JSON download. |

A failed write is undone with an explicit reverse function, not by re-reading the data. A re-read can fail during an outage, which is how the audit found an unsaved urge still visible in the journal.

## Error categories

These are defined in `src/data/errors.ts` and mapped in `src/data/api.ts`.

| Code | Cause | Retried? |
| --- | --- | --- |
| `network` | No response at all | Yes, queued |
| `server-unavailable` | 502, 503, 504, 429, or a non-JSON 5xx (the Next proxy answered because Django is down) | Yes, queued |
| `server-error` | A JSON 5xx: Django answered with an unexpected error | Yes, at most 6 times, then failed |
| `auth-expired` | 401, or 403 with code `unauthorized` | Queued until the same user signs in again |
| `forbidden` | Any other 403 | No |
| `invalid` | 400 | No |
| `conflict` | 409 | No |
| `storage-unavailable` / `quota` / `corrupt` | Browser storage problems | No |

## Account states

Defined in `src/data/auth.ts`:

```
checking ─GET /me/ 200─▶ signed-in ──network/5xx──▶ offline ──probe 200, same id──▶ signed-in
    │                        │                          ▲
    │                        └──403 unauthorized──▶ expired ──login, same id──▶ signed-in (queue sent)
    ├─ 403 + no remembered account ─▶ anonymous (guest)
    └─ network + no remembered account ─▶ unavailable (guest)
```

- **Remembered account.** `localStorage["neurofocus:auth-hint"]` stores only `{ userId }`. When the server can't be reached, this keeps the app in that user's account context instead of guest mode. Authentication itself is still the HttpOnly session cookie.
- **Offline.** The app shows the account's last server snapshot, cached in IndexedDB, plus its queued records. It re-checks `GET /me/` with growing delays (3 s up to 60 s), and also on the browser's `online` event and when the tab becomes visible.
- **Expired.** Nothing is sent. New records are queued for this account. A banner offers "Prijavi se ponovo".
- **Network errors are never read as "not signed in".** Only an actual answer from the server can say that.

## Outbox

Implemented in `src/data/outbox.ts` and `src/data/sync.ts`.

- **Loading.** The account is loaded from `GET /me/state/`, which returns results without their trials. The cached snapshot stays light the same way. Trials of a queued result stay in the outbox until the server confirms them.
- **Storage.** IndexedDB database `neurofocus-sync` with two stores:
  - `outbox`: one row per queued write, keyed by op id and indexed by owner
  - `snapshots`: the last server data for each account
- **Owner.** Every op records the user ID it belongs to. A sync repository only ever reads and sends its own owner's ops. Ops are sent only after `GET /me/` returned that same ID, so they can't reach another account.
- **Idempotency.** Each record keeps its client UUID. Django treats a repeated UUID with identical content as a no-op (200), and session, distraction and programme-run endpoints are idempotent by ID. Replaying an op can't create a duplicate, including an op that a closed tab left in the "syncing" state.
- **Order and coalescing.**
  - Ops are sent oldest first.
  - Queued preference changes merge into one PATCH.
  - A programme run keeps only its latest state.
  - Deleting an urge that is still queued removes it from the queue, with no request.
- **Retries.** Backoff is 2 s doubling up to 5 min, with jitter. Permanent refusals (400, 403, 409) are marked failed and never retried automatically. The banner offers a JSON download or discard.
- **Tabs.** A Web Locks lock (`neurofocus-sync:<userId>`) means only one tab sends at a time, and it re-reads the queue under the lock.
- **Account changes.**
  - Logout keeps the account's queue; it is sent when that account signs in again.
  - Signing in as someone else leaves the other account's queue untouched; the account page shows a count.
  - Deleting the account removes that account's queue and snapshot.
- **No IndexedDB.** If a write can't be sent and can't be queued either, it fails with `notQueued`. The user is told it was saved nowhere.

## Guest data

Guests keep using `localStorage["neurofocus:data:v3"]` exactly as before. Account mode never reads or writes it. Moving guest history to an account remains the explicit "Prenesi na nalog" upload.

## Tests

- `tests/sync.test.ts` uses an in-memory fake of Django with real idempotency rules. It covers outage, 503, proxy 500, storage failure, expiry and re-authentication, reload, replay after a crash, a different user, validation failures, two tabs, backoff and coalescing.
- `e2e/sync.spec.ts` runs against the real Django and PostgreSQL. Run it with:

  ```bash
  E2E_BACKEND=1 E2E_PORT=3000 npx playwright test e2e/sync.spec.ts
  ```

  Outages are produced with request routing; expiry by deleting the user's Django sessions.
