import { type Page, expect, test } from "@playwright/test";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

/**
 * Account analytics in the browser against the real Django + PostgreSQL:
 * Insights (activity, paginated history, filters, configuration-only trends,
 * distraction timing), dashboard totals, verification labels, demo separation,
 * research consent and isolation between users. Runs with E2E_BACKEND=1.
 */
test.skip(!process.env.E2E_BACKEND, "needs the Django backend: E2E_BACKEND=1");
test.describe.configure({ mode: "serial", timeout: 180_000 });

const BACKEND = process.env.NEUROFOCUS_BACKEND_DIR ?? resolve(__dirname, "../../neurofocus-backend");
const PASSWORD = "analitika-lozinka-2026";
const stamp = Date.now();
let n = 0;
const email = () => `e2e-analytics-${stamp}-${n++}@neurofocus.test`;
type Json = Record<string, unknown>;
const golden = (name: string) => JSON.parse(readFileSync(`${BACKEND}/tests/fixtures/${name}_golden.json`, "utf8")).results as Json[];

async function api(page: Page, method: string, path: string, body?: unknown) {
  return page.evaluate(
    async ([method, path, body]) => {
      const tok = document.cookie.match(/csrftoken=([^;]+)/)?.[1] ?? "";
      const r = await fetch(`/api/v1/${path}`, { method, headers: { "Content-Type": "application/json", "X-CSRFToken": tok }, body: body ? JSON.stringify(body) : undefined });
      return { status: r.status, json: (await r.json().catch(() => null)) as Json };
    },
    [method, path, body] as const,
  );
}

async function register(page: Page) {
  const e = email();
  await page.goto("/");
  await page.evaluate(async ([e, p]) => {
    await fetch("/api/v1/auth/csrf/");
    const tok = document.cookie.match(/csrftoken=([^;]+)/)![1];
    await fetch("/api/v1/auth/register/", { method: "POST", headers: { "Content-Type": "application/json", "X-CSRFToken": tok }, body: JSON.stringify({ email: e, password: p }) });
  }, [e, PASSWORD] as const);
  return e;
}

/** Submits fixture results as this user, with fresh ids and recent timestamps (spread over days). */
async function submit(page: Page, results: Json[]) {
  for (const [i, r] of results.entries()) {
    const t = Date.now() - (i % 5) * 86_400_000 - 3_600_000;
    const body = { ...r, id: crypto.randomUUID(), sessionId: crypto.randomUUID(), startedAt: new Date(t - 120_000).toISOString(), completedAt: new Date(t).toISOString() };
    expect((await api(page, "POST", "exercise-results/", body)).status).toBe(201);
  }
}

const section = (page: Page) => page.getByTestId("account-analytics");

/** A task version that exists only during this file, for the "unverified" label. */
const SPARE_VERSION = 99;
function django(code: string) {
  const r = spawnSync(`${BACKEND}/.venv/bin/python`, ["manage.py", "shell", "-c", code], { cwd: BACKEND });
  expect(r.status, r.stderr.toString()).toBe(0);
}

test("empty account: clear empty states, nothing invented", async ({ page }) => {
  await register(page);
  await page.goto("/insights");
  await expect(section(page)).toBeVisible();
  await expect(section(page)).toContainText("Još nema rezultata za ovaj izbor.");
  await expect(section(page)).toContainText("Izaberite vježbu da vidite trend");
  await expect(section(page)).toContainText("U posljednjih 30 dana nema zabilježenih ometanja.");
  await expect(page.getByTestId("activity-totals")).toContainText("0 vježbi");
});

test("history: paginated, filtered by exercise, level and configuration; trends only within one configuration", async ({ page }) => {
  await register(page);
  const stroop = golden("stroop");
  // 11 Stroop results: 3 beginner, 1 intermediate (single result on its configuration), 7 others.
  const beginner = stroop.filter((r) => r.configKey === "stroop|default|beginner|-");
  const intermediate = stroop.filter((r) => r.configKey === "stroop|default|intermediate|-").slice(0, 1);
  const advancedTimed = stroop.filter((r) => r.configKey === "stroop|default|advanced|timed=true");
  const adaptive = stroop.filter((r) => r.configKey === "stroop|default|adaptive|-").slice(0, 3);
  const flanker = golden("flanker").slice(0, 1);
  await submit(page, [...beginner, ...intermediate, ...advancedTimed, ...adaptive, ...flanker]);

  await page.goto("/insights");
  const rows = page.getByTestId("history-table").locator("tbody tr");
  await expect(rows).toHaveCount(10);
  await expect(section(page)).toContainText("Strana 1 od 2");
  await section(page).getByRole("button", { name: "Sljedeća" }).click();
  await expect(rows).toHaveCount(1);
  await expect(section(page)).toContainText("Strana 2 od 2");

  // Exercise filter
  await page.getByTestId("filter-exercise").selectOption("stroop");
  await expect(section(page)).toContainText("Strana 1 od 1");
  await expect(rows).toHaveCount(10);
  // Level filter narrows to the three beginner results
  await page.getByTestId("filter-level").selectOption("beginner");
  await expect(rows).toHaveCount(3);
  // The trend follows that configuration (3 results → chart, no "needs two")
  await expect(page.getByTestId("trend")).toContainText("verzija zadatka 1");
  await expect(page.getByTestId("trend-needs-two")).toHaveCount(0);
  await expect(page.getByTestId("trend").getByRole("img")).toBeVisible();

  // A configuration with a single result explains the two-result minimum.
  await page.getByTestId("filter-level").selectOption("intermediate");
  await expect(rows).toHaveCount(1);
  await expect(page.getByTestId("trend-needs-two")).toContainText("Za trend su potrebna bar 2 rezultata na istoj postavci");
  await expect(page.getByTestId("trend-needs-two")).toContainText("Sada: 1");

  // Configuration filter: only that configKey's results
  await page.getByTestId("filter-level").selectOption("");
  const options = await page.getByTestId("filter-config").locator("option").allInnerTexts();
  expect(options.length).toBe(5); // "Sve postavke" + 4 configurations
  await page.getByTestId("filter-config").selectOption("stroop|default|advanced|timed=true");
  await expect(rows).toHaveCount(3);

  // Verification labels come from the server
  await expect(rows.first().locator("[data-verification=verified]")).toHaveText("Provjereno na serveru");

  // Activity: counts per day and per week, from the server
  await expect(page.getByTestId("activity-totals")).toContainText("11 vježbi");
  await section(page).getByRole("radio", { name: "12 sedmica" }).click();
  await expect(page.getByTestId("activity-totals")).toContainText("aktivni");
});

test("dashboard totals, verification labels and demo separation", async ({ page }) => {
  await register(page);
  await submit(page, golden("stroop").slice(0, 2));
  // A task version without a server scorer (all v1 exercises have one): stored, labelled "not independently verified".
  django(`from apps.exercises.models import ExerciseTaskVersion; ExerciseTaskVersion.objects.get_or_create(exercise_id="pattern-recognition", version=${SPARE_VERSION})`);
  const unverified = {
    id: crypto.randomUUID(), schemaVersion: 3, taskVersion: SPARE_VERSION, source: "user", exerciseId: "pattern-recognition", sessionId: crypto.randomUUID(),
    difficulty: { level: "beginner", params: {}, options: {} }, configKey: "pattern-recognition|default|beginner|-", seed: 1,
    startedAt: new Date(Date.now() - 60_000).toISOString(), completedAt: new Date().toISOString(), durationMs: 60_000, interruptions: 0,
    trials: [{ index: 0, block: 0, condition: "x", stimulus: "x", responseMode: "choice", scored: true, expected: "a", response: "a", correct: true, rtMs: 900, outcome: "correct" }],
    metrics: { accuracy: 1 }, primaryMetric: "accuracy", accuracy: 1, medianRtMs: 900,
  };
  expect((await api(page, "POST", "exercise-results/", unverified)).status).toBe(201);

  await page.goto("/dashboard");
  const overview = page.getByTestId("account-overview");
  await expect(overview).toContainText("3");
  await expect(overview).toContainText("završenih vježbi");
  await expect(page.locator("[data-verification=verified]").first()).toBeVisible();
  await expect(page.locator("[data-verification=unverified]").first()).toHaveText("Sačuvano, bez nezavisne provjere");

  // The demo example never mixes with account analytics.
  await page.goto("/insights");
  await expect(section(page)).toBeVisible();
  const demo = page.getByRole("radio", { name: "Primjer (demo)" });
  if (await demo.isVisible().catch(() => false)) {
    await demo.click();
    await expect(section(page)).toHaveCount(0);
  }
  const state = (await api(page, "GET", "me/state/")).json as { data: { exerciseResults: { source: string; trials?: unknown }[] } };
  expect(state.data.exerciseResults.every((r) => r.source === "user" && r.trials === undefined)).toBe(true);
});

test("research consent: explicit, versioned opt-in and withdrawal, with history", async ({ page }) => {
  await register(page);
  await page.goto("/account");
  const box = page.getByTestId("research-consent");
  await expect(box.getByTestId("consent-status")).toContainText("Niste dali pristanak");
  await expect(box.getByTestId("consent-text")).toContainText("dobrovoljan");
  const grant = box.getByRole("button", { name: "Pristajem na učešće" });
  await expect(grant).toBeDisabled(); // nothing happens without the explicit confirmation
  await box.getByRole("checkbox").check();
  await grant.click();
  await expect(box.getByTestId("consent-status")).toContainText("Dali ste pristanak za verziju 2026-11-v1");
  let c = (await api(page, "GET", "me/consent/")).json as { status: { valid: boolean }; history: { action: string }[] };
  expect(c.status.valid).toBe(true);
  await box.getByRole("button", { name: "Povuci pristanak" }).click();
  await expect(box).toContainText("Pristanak je povučen");
  c = (await api(page, "GET", "me/consent/")).json as typeof c;
  expect(c.status.valid).toBe(false);
  expect(c.history.map((h) => h.action)).toEqual(["withdrawn", "granted"]);
});

test("another user sees none of it", async ({ page }) => {
  await register(page);
  await page.goto("/insights");
  await expect(section(page)).toContainText("Još nema rezultata za ovaj izbor.");
  expect(((await api(page, "GET", "exercise-results/")).json.count as number)).toBe(0);
  expect((((await api(page, "GET", "analytics/overview/")).json.summary as Json).exerciseResults as number)).toBe(0);
});

test("a real exercise result shows the server's verification on the result screen", async ({ page }) => {
  await register(page);
  await page.goto("/training/stroop");
  await page.getByRole("radio", { name: /Početni/ }).check();
  await page.getByRole("button", { name: "Počni vježbu", exact: true }).first().click();
  for (let i = 0; i < 400; i++) {
    if (await page.getByText(/Šta ovo znači/).first().isVisible().catch(() => false)) break;
    const live = await page
      .waitForFunction(() => [...document.querySelectorAll("button[aria-disabled]")].some((b) => b.getAttribute("aria-disabled") === "false"), null, { timeout: 3000 })
      .then(() => true)
      .catch(() => false);
    if (live) await page.keyboard.press(["1", "2", "3"][i % 3]);
    await page.waitForTimeout(60);
  }
  const v = page.getByTestId("result-verification");
  await expect(v.locator("[data-verification=verified]")).toHaveText("Provjereno na serveru");
  await v.getByText("Šta znači provjera?").click();
  await expect(v).toContainText("Provjera je tehnička");
});

test("one source of numbers: server view when online, labelled device view otherwise", async ({ page, browser }) => {
  await register(page);
  const at = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();
  const urges = ["stress", "stress", "notification"].map((trigger, i) => ({
    id: crypto.randomUUID(), source: "user", at: at(i + 1), trigger, kind: "urge", outcome: "resisted",
  }));
  expect((await api(page, "POST", "distractions/", urges)).status).toBe(201);

  await page.goto("/insights");
  await expect(section(page)).toBeVisible();
  // The old device-computed duplicates are not shown next to the server's numbers.
  await expect(page.getByRole("heading", { name: "Vrijeme fokusa" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Trend vježbi" })).toHaveCount(0);
  await expect(page.getByRole("radiogroup", { name: "Period" })).toHaveCount(0);
  await expect(page.getByTestId("device-view-note")).toHaveCount(0);
  const triggers = page.getByTestId("server-triggers");
  await expect(triggers).toContainText("Stres");
  await expect(triggers.locator("li").first()).toContainText("2");

  // Server unreachable: the device view comes back, clearly labelled.
  await page.context().route("**/api/v1/**", (r) => r.abort("connectionrefused"));
  await page.reload();
  await expect(page.getByTestId("device-view-note")).toContainText("Nema veze sa serverom");
  await expect(page.getByRole("heading", { name: "Vrijeme fokusa" })).toBeVisible();
  await expect(page.getByTestId("account-analytics-offline")).toBeVisible();
  await page.context().unroute("**/api/v1/**");

  // A guest sees this browser's data, labelled as such.
  const guest = await browser.newPage();
  await guest.goto("/insights");
  await guest.waitForLoadState("networkidle");
  // A new guest starts on the demo example (no own data yet); switch to "Moji podaci".
  await guest.getByRole("radio", { name: "Moji podaci" }).click();
  await expect(guest.getByTestId("device-view-note")).toContainText("iz ovog pregledača");
  await expect(guest.getByTestId("account-analytics")).toHaveCount(0);
  await guest.close();
});

test.afterAll(() => {
  spawnSync(`${BACKEND}/.venv/bin/python`, ["manage.py", "shell", "-c", `from apps.accounts.models import User; User.objects.filter(email__startswith="e2e-analytics-${stamp}").delete()`], { cwd: BACKEND });
  spawnSync(`${BACKEND}/.venv/bin/python`, ["manage.py", "shell", "-c", `from apps.exercises.models import ExerciseResult, ExerciseTaskVersion; ExerciseResult.objects.filter(task_version=${SPARE_VERSION}).exists() or ExerciseTaskVersion.objects.filter(version=${SPARE_VERSION}).delete()`], { cwd: BACKEND });
});
