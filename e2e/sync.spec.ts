import { type Page, expect, test } from "@playwright/test";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";

/**
 * Outage, expiry and sync behaviour against the real stack: this Next.js app,
 * Django on :8000 and PostgreSQL. Outages are produced with Playwright request
 * routing (the browser sees exactly what it sees when Django is down behind the
 * proxy: no response, or a non-JSON 5xx). Expired sessions are produced by
 * deleting the user's session rows in Django.
 *   E2E_BACKEND=1 E2E_PORT=3000 npx playwright test e2e/sync.spec.ts
 */
test.skip(!process.env.E2E_BACKEND, "needs the Django backend: E2E_BACKEND=1");
test.describe.configure({ mode: "serial", timeout: 180_000 });

const BACKEND = process.env.NEUROFOCUS_BACKEND_DIR ?? resolve(__dirname, "../../neurofocus-backend");
const PASSWORD = "sync-lozinka-2026x";
const stamp = Date.now();
let n = 0;
const newEmail = () => `e2e-sync-${stamp}-${n++}@neurofocus.test`;

function django(code: string) {
  const r = spawnSync(`${BACKEND}/.venv/bin/python`, ["manage.py", "shell", "-c", code], { cwd: BACKEND, encoding: "utf8" });
  if (r.status !== 0) throw new Error(r.stderr);
  return r.stdout.trim().split("\n").at(-1) ?? "";
}

/** Ends every server-side session of this user, like an expired cookie. */
function expireSessions(email: string) {
  django(`from django.contrib.sessions.models import Session
from apps.accounts.models import User
uid = str(User.objects.get(email="${email}").pk)
for s in Session.objects.all():
    if s.get_decoded().get("_auth_user_id") == uid: s.delete()`);
}

async function api(page: Page, method: string, path: string, body?: unknown) {
  return page.evaluate(
    async ([method, path, body]) => {
      const tok = document.cookie.match(/csrftoken=([^;]+)/)?.[1] ?? "";
      const r = await fetch(`/api/v1/${path}`, { method, headers: { "Content-Type": "application/json", "X-CSRFToken": tok }, body: body ? JSON.stringify(body) : undefined });
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- test helper reads arbitrary API JSON
      return { status: r.status, json: (await r.json().catch(() => null)) as any };
    },
    [method, path, body] as const,
  );
}

async function registerAndSignIn(page: Page, email = newEmail()) {
  await page.goto("/account");
  await page.getByRole("tab", { name: "Registracija" }).click();
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Lozinka", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Napravi nalog" }).click();
  await expect.poll(async () => (await api(page, "GET", "me/")).status, { timeout: 15000 }).toBe(200);
  return email;
}

/** Signs in through the form. Django allows 10 auth requests per minute per IP; this suite can hit that, so wait it out like a user would. */
async function signIn(page: Page, email: string) {
  await page.goto("/account");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Lozinka", { exact: true }).fill(PASSWORD);
  for (let attempt = 0; attempt < 4; attempt++) {
    await page.getByRole("button", { name: "Prijavi se" }).click();
    const ok = await expect
      .poll(async () => (await api(page, "GET", "me/")).status, { timeout: 5000 })
      .toBe(200)
      .then(() => true)
      .catch(() => false);
    if (ok) return;
    await expect(page.getByText("Previše pokušaja")).toBeVisible(); // only the throttle may delay us
    await page.waitForTimeout(20_000);
  }
  throw new Error("sign-in did not succeed");
}

async function logUrge(page: Page, trigger: string) {
  await page.goto("/balance");
  await page.getByText(trigger, { exact: true }).first().click();
  await page.getByRole("radio", { name: "Odoljeno" }).click();
  await page.getByRole("button", { name: "Zabilježi" }).click();
}

async function playStroop(page: Page) {
  await page.goto("/training/stroop");
  await page.getByRole("radio", { name: /Početni/ }).check();
  await page.getByRole("button", { name: "Počni vježbu", exact: true }).first().click();
  for (let i = 0; i < 400; i++) {
    if (await page.getByText(/Šta ovo znači/).first().isVisible().catch(() => false)) return;
    const live = await page
      .waitForFunction(() => [...document.querySelectorAll("button[aria-disabled]")].some((b) => b.getAttribute("aria-disabled") === "false"), null, { timeout: 3000 })
      .then(() => true)
      .catch(() => false);
    if (live) await page.keyboard.press(["1", "2", "3"][i % 3]);
    await page.waitForTimeout(60);
  }
  throw new Error("exercise did not finish");
}

/** What the browser has queued in IndexedDB (owner, kind, state). */
async function outbox(page: Page) {
  return page.evaluate(
    () =>
      new Promise<{ owner: string; kind: string; state: string; recordIds: string[] }[]>((resolve) => {
        const open = indexedDB.open("neurofocus-sync");
        open.onsuccess = () => {
          const db = open.result;
          if (!db.objectStoreNames.contains("outbox")) return resolve([]);
          const r = db.transaction("outbox").objectStore("outbox").getAll();
          r.onsuccess = () => resolve(r.result);
        };
        open.onerror = () => resolve([]);
      }),
  );
}

const banner = (page: Page) => page.locator("[data-connection]");
const down = (page: Page) => page.context().route("**/api/v1/**", (r) => r.abort("connectionrefused"));
const up = (page: Page) => page.context().unroute("**/api/v1/**");

test("1/2/3/6/8 · exercise finished during an outage: queued, survives reload, uploaded exactly once", async ({ page }) => {
  await registerAndSignIn(page);
  const me = (await api(page, "GET", "me/")).json;

  await page.goto("/training/stroop");
  await down(page);
  await playStroop(page);
  // Saved on this device and labelled as waiting, never as synced.
  await expect(page.locator("[data-sync-state]")).toHaveText(/sačuvan na ovom uređaju i čeka slanje/);
  await expect(page.getByText("Rezultat nije sačuvan.")).toHaveCount(0);
  await expect(banner(page)).toContainText("Nema veze sa serverom");
  const queued = await outbox(page);
  expect(queued).toHaveLength(1);
  expect(queued[0]).toMatchObject({ owner: me.id, kind: "result", state: "pending" });
  const resultId = queued[0].recordIds[0];

  // Reload while the server is still unreachable: same account, result still there and still waiting.
  await page.reload();
  await expect(banner(page)).toContainText(me.email);
  await page.goto("/dashboard");
  await expect(page.locator("main")).toContainText("Stroop");
  expect(await page.evaluate(() => localStorage.getItem("neurofocus:data:v3"))).toBeNull(); // nothing leaked into guest storage

  // Server back: the identity is re-verified and the queue sent.
  await up(page);
  await banner(page).getByRole("button", { name: "Pokušaj ponovo" }).click();
  await expect(banner(page)).toHaveCount(0, { timeout: 15000 });
  expect(await outbox(page)).toHaveLength(0);
  const list = await api(page, "GET", "exercise-results/");
  expect(list.json.results.map((r: { id: string }) => r.id)).toEqual([resultId]);
  expect(list.json.results[0].validation.status).toBe("verified");
  expect(django(`from apps.exercises.models import ExerciseResult; print(ExerciseResult.objects.filter(id="${resultId}").count())`)).toBe("1");
});

test("2 · HTTP 503 and proxy 500 show 'server unavailable', not a browser-storage message", async ({ page }) => {
  await registerAndSignIn(page);
  await page.context().route("**/api/v1/distractions/**", (r) => r.fulfill({ status: 503, body: "Service Unavailable" }));
  await logUrge(page, "Stres");
  await expect(page.getByText("Zabilježeno na ovom uređaju — čeka slanje na nalog.")).toBeVisible();
  await expect(page.locator("[data-sync-state]").first()).toHaveText("Čeka slanje");
  await expect(banner(page)).toContainText("Nema veze sa serverom");
  await expect(page.getByText(/privatni režim/)).toHaveCount(0);
  await page.context().unroute("**/api/v1/distractions/**");
  await banner(page).getByRole("button", { name: "Pokušaj ponovo" }).click();
  await expect(page.locator("[data-sync-state]")).toHaveCount(0, { timeout: 15000 });
  expect((await api(page, "GET", "distractions/")).json.count).toBe(1);
});

test("3 · server down and IndexedDB blocked: the write fails visibly and leaves no ghost record", async ({ browser }) => {
  const ctx = await browser.newContext();
  await ctx.addInitScript(() => {
    Object.defineProperty(window, "indexedDB", { get: () => ({ open: () => { throw new DOMException("blocked", "SecurityError"); } }) });
  });
  const page = await ctx.newPage();
  await registerAndSignIn(page);
  await down(page);
  await logUrge(page, "Dosada");
  const alert = page.getByRole("alert").filter({ hasText: "Promjena nije sačuvana" });
  await expect(alert).toBeVisible();
  await expect(alert).toContainText("ne može da sačuva zapis lokalno");
  await expect(page.getByText("Nije sačuvano")).toBeVisible();
  await expect(page.getByText("Dnevnik je prazan")).toBeVisible(); // no unsaved entry in the journal
  await ctx.close();
});

test("4/5 · session expires before a save: expired state, sign-in action, same account uploads once", async ({ page }) => {
  const email = await registerAndSignIn(page);
  expireSessions(email);
  await logUrge(page, "Buka ili okruženje");
  await expect(banner(page)).toContainText("Prijava je istekla", { timeout: 15000 });
  await expect(page.getByText("Dnevnik je prazan")).toHaveCount(0);
  await expect(page.locator("[data-sync-state]").first()).toHaveText("Čeka slanje");
  expect(await page.evaluate(() => localStorage.getItem("neurofocus:data:v3"))).toBeNull(); // not silently a guest

  await banner(page).getByRole("link", { name: "Prijavi se ponovo" }).click();
  await expect(page.getByTestId("account-expired")).toBeVisible();
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Lozinka", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Prijavi se" }).click();
  await expect.poll(async () => (await api(page, "GET", "distractions/")).json?.count, { timeout: 15000 }).toBe(1);
  expect(await outbox(page)).toHaveLength(0);
});

test("9 · another account signs in while records are pending: they stay with their owner", async ({ page }) => {
  const ana = await registerAndSignIn(page);
  expireSessions(ana);
  await logUrge(page, "Umor ili glad");
  await expect(banner(page)).toContainText("Prijava je istekla", { timeout: 15000 });
  const anaOps = await outbox(page);
  expect(anaOps).toHaveLength(1);

  // Boris signs in on the same browser.
  const boris = newEmail();
  await page.goto("/account");
  await page.getByRole("tab", { name: "Registracija" }).click();
  await page.getByLabel("Email").fill(boris);
  await page.getByLabel("Lozinka", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Napravi nalog" }).click();
  await expect.poll(async () => (await api(page, "GET", "me/")).json?.email, { timeout: 15000 }).toBe(boris);
  await page.goto("/account");
  await expect(page.getByTestId("account-sync-info")).toContainText("drugog naloga");
  expect((await api(page, "GET", "distractions/")).json.count).toBe(0);
  expect(await outbox(page)).toEqual(anaOps); // untouched, still Ana's

  await page.getByRole("button", { name: "Odjavi se" }).click();
  await signIn(page, ana);
  await expect.poll(async () => (await api(page, "GET", "distractions/")).json?.count, { timeout: 15000 }).toBe(1);
  expect(await outbox(page)).toHaveLength(0);
});

test("10 · a record the server refuses is marked failed, not retried, and can be exported or discarded", async ({ page }) => {
  await registerAndSignIn(page);
  await down(page);
  await logUrge(page, "Stres");
  await up(page);
  let refusals = 0;
  await page.context().route("**/api/v1/distractions/", (r) => {
    refusals += 1;
    return r.fulfill({ status: 400, contentType: "application/json", body: JSON.stringify({ error: { code: "validation", message: "Neispravni podaci.", fields: {} } }) });
  });
  await banner(page).getByRole("button", { name: "Pokušaj ponovo" }).click();
  await expect(banner(page)).toContainText("Server nije prihvatio 1 zapis", { timeout: 15000 });
  await expect(page.locator("[data-sync-state=failed]").first()).toHaveText("Nije poslato");
  const before = refusals;
  await page.reload();
  await page.waitForTimeout(2500);
  expect(refusals).toBe(before); // never retried automatically, not even after a reload
  const download = page.waitForEvent("download");
  await banner(page).getByRole("button", { name: "Preuzmi (JSON)" }).click();
  expect((await download).suggestedFilename()).toMatch(/neposlati-zapisi/);
  page.once("dialog", (d) => d.accept());
  await banner(page).getByRole("button", { name: "Odbaci" }).click();
  await expect(banner(page)).toHaveCount(0);
  expect(await outbox(page)).toHaveLength(0);
});

test("7/11 · two tabs and a double-click never create duplicates", async ({ context }) => {
  const one = await context.newPage();
  await registerAndSignIn(one);
  await down(one);
  for (const t of ["Stres", "Dosada"]) {
    await logUrge(one, t);
    // Wait for the stored confirmation before the next navigation; a reload within milliseconds
    // of the click could otherwise unload the page before IndexedDB committed the write.
    await expect(one.getByText("Zabilježeno na ovom uređaju — čeka slanje na nalog.")).toBeVisible();
  }
  const two = await context.newPage();
  await two.goto("/balance");
  await up(one);
  await Promise.all([
    banner(one).getByRole("button", { name: "Pokušaj ponovo" }).click(),
    // The second tab may already have reconnected (its banner gone); that is fine.
    banner(two).getByRole("button", { name: "Pokušaj ponovo" }).click({ timeout: 3000 }).catch(() => undefined),
  ]);
  await expect.poll(async () => (await outbox(one)).length, { timeout: 20000 }).toBe(0);
  expect((await api(one, "GET", "distractions/")).json.count).toBe(2);

  await one.goto("/balance");
  await one.getByText("Buka ili okruženje", { exact: true }).click();
  await one.getByRole("radio", { name: "Odoljeno" }).click();
  await one.getByRole("button", { name: "Zabilježi" }).dblclick();
  await expect.poll(async () => (await api(one, "GET", "distractions/")).json.count).toBe(3);
});

test.afterAll(() => {
  django(`from apps.accounts.models import User; print(User.objects.filter(email__startswith="e2e-sync-${stamp}").delete()[0])`);
});
