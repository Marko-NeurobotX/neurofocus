import { type Page, expect, test } from "@playwright/test";
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { resolve } from "node:path";
import { playUntilDone, start } from "./helpers";

/**
 * All 12 exercises in a real browser against Django + PostgreSQL: page, level and
 * variant choice, practice round (never saved), a full run with keyboard or pointer
 * input, the result screen, the stored result and its trials, the server's own
 * verification, history, analytics and the Unfold admin. One account for the whole
 * file; it and a temporary admin are deleted at the end. Runs with E2E_BACKEND=1.
 *
 * The answers are simple (one key, or the first cells), not correct ones: what is
 * tested is that every real session reaches the server intact and re-scores identically.
 */
test.skip(!process.env.E2E_BACKEND, "needs the Django backend: E2E_BACKEND=1");
test.describe.configure({ mode: "serial", timeout: 300_000 });

const BACKEND = process.env.NEUROFOCUS_BACKEND_DIR ?? resolve(__dirname, "../../neurofocus-backend");
const ADMIN_ORIGIN = process.env.E2E_ADMIN_ORIGIN ?? "http://localhost:8000";
const stamp = Date.now();
const EMAIL = `e2e-exercises-${stamp}@neurofocus.test`;
const ADMIN_EMAIL = `e2e-exercises-admin-${stamp}@neurofocus.test`;
const ADMIN_PASSWORD = randomBytes(18).toString("base64url");
const STATE = `test-results/.exercises-${stamp}.json`;
/** A clean context: the file-wide storageState option would otherwise apply to every new context. */
const EMPTY = { cookies: [], origins: [] };

type Plan = {
  id: string;
  level: RegExp;
  variant?: string;
  /** Key to press while a stimulus is live (null = withhold). */
  key?: (i: number) => string | null;
  /** Span tasks: tap cells or symbols instead of pressing keys. */
  taps?: boolean;
};

const PLAN: Plan[] = [
  { id: "stroop", level: /Početni/, key: (i) => ["1", "2", "3"][i % 3] },
  { id: "flanker", level: /Početni/, key: (i) => (i % 2 ? "ArrowLeft" : "ArrowRight") },
  { id: "go-no-go", level: /Početni/, variant: "Slova", key: (i) => (i % 4 ? " " : null) },
  { id: "task-switching", level: /Početni/, key: (i) => (i % 2 ? "ArrowLeft" : "ArrowRight") },
  { id: "sustained-attention", level: /Početni/, key: (i) => (i % 5 ? " " : null) },
  { id: "visual-search", level: /Početni/, key: (i) => (i % 2 ? "j" : "f") },
  { id: "n-back", level: /Početni/, variant: "Simbol", key: (i) => (i % 3 ? null : "j") },
  { id: "memory-grid", level: /Početni/, variant: "Uzorak", taps: true },
  { id: "sequence-recall", level: /Početni/, taps: true },
  { id: "symbol-matching", level: /Prilagodljivi/, key: (i) => (i % 3 ? "j" : "f") },
  { id: "rule-shift", level: /Početni/, key: (i) => String((i % 4) + 1) },
  { id: "pattern-recognition", level: /Prilagodljivi/, key: (i) => String((i % 4) + 1) },
];

type Json = Record<string, unknown> & { results?: Json[]; count?: number };

async function api(page: Page, path: string): Promise<Json> {
  return page.evaluate(async (path) => (await fetch(`/api/v1/${path}`)).json(), path);
}

/** Span tasks: during each recall phase tap enabled cells / symbols in turn until the phase ends. */
async function tapUntilDone(page: Page, done: RegExp) {
  for (let trial = 0; trial < 40; trial++) {
    for (let w = 0; w < 300; w++) {
      if (await page.getByText(done).first().isVisible().catch(() => false)) return;
      if (await page.locator("main button:not([disabled])[aria-label]").filter({ hasText: /^\d*$/ }).count()) break;
      await page.waitForTimeout(50);
    }
    for (let k = 0; k < 12; k++) {
      const enabled = page.locator("main button:not([disabled])[aria-label]").filter({ hasText: /^\d*$/ });
      if (!(await enabled.count())) break;
      await enabled.nth(k % (await enabled.count())).dispatchEvent("pointerdown");
      await page.waitForTimeout(60);
    }
  }
  throw new Error("span task did not finish");
}

async function play(page: Page, plan: Plan, done: RegExp) {
  if (plan.taps) return tapUntilDone(page, done);
  let i = 0;
  await playUntilDone(page, async () => plan.key!(i++));
}

const stored: Record<string, Json> = {};

test.beforeAll(async ({ browser }) => {
  const page = await browser.newPage({ storageState: EMPTY });
  await page.goto("/");
  const status = await page.evaluate(async ([e, p]) => {
    await fetch("/api/v1/auth/csrf/");
    const tok = document.cookie.match(/csrftoken=([^;]+)/)![1];
    const r = await fetch("/api/v1/auth/register/", { method: "POST", headers: { "Content-Type": "application/json", "X-CSRFToken": tok }, body: JSON.stringify({ email: e, password: p }) });
    return r.status;
  }, [EMAIL, "vjezbe-lozinka-2026"] as const);
  expect(status).toBe(201);
  await page.context().storageState({ path: STATE });
  await page.close();
});

test.use({ storageState: STATE });

for (const plan of PLAN) {
  test(`${plan.id}: practice, full run, stored, verified by the server`, async ({ page }) => {
    await page.goto(`/training/${plan.id}`);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    if (plan.variant) await page.getByRole("radio", { name: plan.variant }).click();

    // Practice: feedback round, never saved.
    await start(page, plan.level, true);
    await play(page, plan, /Probni krug je završen/);
    await expect(page.getByText("Probni krug je završen")).toBeVisible();
    expect((await api(page, `exercise-results/?exercise=${plan.id}`)).count).toBe(0);

    // The real run.
    await page.getByRole("button", { name: "Počni vježbu", exact: true }).first().click();
    await play(page, plan, /Šta ovo znači/);
    await expect(page.getByText("Šta ovo znači").first()).toBeVisible();
    await expect(page.getByTestId("result-verification").locator("[data-verification=verified]")).toHaveText("Provjereno na serveru", { timeout: 20_000 });

    const list = await api(page, `exercise-results/?exercise=${plan.id}`);
    expect(list.count).toBe(1);
    const summary = list.results![0] as Json & { validation: { status: string }; trialCount: number; difficulty: { level: string } };
    expect(summary.validation.status).toBe("verified");
    expect(summary.trialCount).toBeGreaterThan(0);
    if (plan.variant) expect(summary.variant).toBeDefined();
    const full = (await api(page, `exercise-results/${summary.id}/`)) as Json & { trials: { rtMs: number | null; response: string | null }[] };
    expect(full.trials).toHaveLength(summary.trialCount);
    expect(full.trials.some((t) => t.response !== null && t.rtMs !== null)).toBe(true); // responses and response times recorded
    stored[plan.id] = summary;
  });
}

test("history and analytics hold exactly these 12 verified results", async ({ page }) => {
  expect(Object.keys(stored)).toHaveLength(12);
  const overview = (await (async () => {
    await page.goto("/");
    return api(page, "analytics/overview/");
  })()) as Json & { summary: { exerciseResults: number; validation: Record<string, number>; exercises: { exerciseId: string; count: number }[] } };
  expect(overview.summary.exerciseResults).toBe(12);
  expect(overview.summary.validation).toMatchObject({ verified: 12, mismatch: 0, unverified: 0 });
  expect(Object.fromEntries(overview.summary.exercises.map((e) => [e.exerciseId, e.count]))).toEqual(Object.fromEntries(PLAN.map((p) => [p.id, 1])));

  await page.goto("/insights");
  const section = page.getByTestId("account-analytics");
  await expect(section).toBeVisible({ timeout: 20_000 });
  await expect(section.getByText("Provjereno na serveru").first()).toBeVisible();
});

test("Unfold admin shows every result with its trials", async ({ browser }) => {
  const made = spawnSync(
    `${BACKEND}/.venv/bin/python`,
    ["manage.py", "shell", "-c", "import os; from apps.accounts.models import User; User.objects.create_superuser(email=os.environ['E2E_ADMIN_EMAIL'], password=os.environ['E2E_ADMIN_PASSWORD'])"],
    { cwd: BACKEND, env: { ...process.env, E2E_ADMIN_EMAIL: ADMIN_EMAIL, E2E_ADMIN_PASSWORD: ADMIN_PASSWORD } },
  );
  expect(made.status, made.stderr.toString()).toBe(0);
  const context = await browser.newContext({ storageState: EMPTY });
  const page = await context.newPage();
  await page.goto(`${ADMIN_ORIGIN}/admin/login/`);
  await page.locator("input[name=username]").fill(ADMIN_EMAIL);
  await page.locator("input[name=password]").fill(ADMIN_PASSWORD);
  await page.locator("form [type=submit]").first().click();
  await page.waitForURL(`${ADMIN_ORIGIN}/admin/`);

  await page.goto(`${ADMIN_ORIGIN}/admin/exercises/exerciseresult/?q=${encodeURIComponent(EMAIL)}`);
  await expect(page.locator("#result_list tbody tr")).toHaveCount(12);
  for (const [id, r] of Object.entries(stored)) {
    await page.goto(`${ADMIN_ORIGIN}/admin/exercises/exerciseresult/${r.id}/change/`);
    await expect(page.getByText(EMAIL).first(), id).toBeVisible();
    // Inline trial rows (first page of at most 50).
    const rows = page.locator("[id$=trials-group] tbody tr.has_original, [id$=trials-group] tbody tr:has(td.field-index)");
    await expect(rows.first(), id).toBeVisible();
    expect(await rows.count(), id).toBe(Math.min(50, r.trialCount as number));
  }
  await context.close();
});

test.afterAll(() => {
  spawnSync(
    `${BACKEND}/.venv/bin/python`,
    ["manage.py", "shell", "-c", `from apps.accounts.models import User; User.objects.filter(email__startswith="e2e-exercises-${stamp}").delete(); User.objects.filter(email__startswith="e2e-exercises-admin-${stamp}").delete()`],
    { cwd: BACKEND },
  );
});
