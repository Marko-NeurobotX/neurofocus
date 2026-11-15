import { expect, test } from "@playwright/test";
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";

/**
 * Password reset through the real UI and Django: the development email backend
 * writes messages to neurofocus-backend/var/emails/, from which the link is read.
 * Runs with E2E_BACKEND=1.
 */
test.skip(!process.env.E2E_BACKEND, "needs the Django backend: E2E_BACKEND=1");

const BACKEND = process.env.NEUROFOCUS_BACKEND_DIR ?? resolve(__dirname, "../../neurofocus-backend");
const OUTBOX = `${BACKEND}/var/emails`;
const OLD = "stara-lozinka-2026x";
const STAMP = Date.now();
const NEW = "nova-lozinka-2026y";

function latestLinkFor(email: string, after: number) {
  let files: string[] = [];
  try {
    files = readdirSync(OUTBOX).filter((f) => statSync(`${OUTBOX}/${f}`).mtimeMs >= after);
  } catch {
    return null;
  }
  for (const f of files.sort().reverse()) {
    // Django writes the message as sent: quoted-printable (=3D, soft line breaks). Decode before reading the link.
    const text = readFileSync(`${OUTBOX}/${f}`, "utf8")
      .replace(/=\r?\n/g, "")
      .replace(/=([0-9A-F]{2})/g, (_, h: string) => String.fromCharCode(parseInt(h, 16)));
    if (!text.includes(`To: ${email}`)) continue;
    const m = text.match(/\/account\/reset\?uid=[^\s]+/);
    if (m) return m[0];
  }
  return null;
}

test("forgot password: generic answer, emailed one-time link, new password works", async ({ page }) => {
  const email = `e2e-reset-${STAMP}@neurofocus.test`;
  await page.goto("/");
  // Earlier e2e files register accounts too; wait out the 10/min auth throttle instead of
  // silently continuing without an account (then no email would ever be sent).
  const registered = await page.evaluate(async ([e, p]) => {
    await fetch("/api/v1/auth/csrf/");
    const tok = document.cookie.match(/csrftoken=([^;]+)/)![1];
    for (let attempt = 0; attempt < 3; attempt++) {
      const res = await fetch("/api/v1/auth/register/", { method: "POST", headers: { "Content-Type": "application/json", "X-CSRFToken": tok }, body: JSON.stringify({ email: e, password: p }) });
      if (res.status === 429) {
        await new Promise((r) => setTimeout(r, (Number(res.headers.get("Retry-After")) || 30) * 1000 + 500));
        continue;
      }
      await fetch("/api/v1/auth/logout/", { method: "POST", headers: { "X-CSRFToken": document.cookie.match(/csrftoken=([^;]+)/)![1] } });
      return res.status;
    }
    return 429;
  }, [email, OLD] as const);
  expect(registered).toBe(201);

  // An unknown address gets exactly the same answer.
  await page.goto("/account");
  await page.getByRole("link", { name: "Zaboravljena lozinka?" }).click();
  await expect(page).toHaveURL(/\/account\/reset$/);
  await page.waitForLoadState("networkidle");
  await page.locator("#reset-email").fill(`nema-${Date.now()}@neurofocus.test`);
  await page.getByRole("button", { name: "Pošalji link" }).click();
  await expect(page.getByTestId("reset-sent")).toBeVisible();
  const generic = await page.getByTestId("reset-sent").innerText();

  const since = Date.now() - 1000;
  await page.goto("/account/reset");
  await page.waitForLoadState("networkidle");
  await page.locator("#reset-email").fill(email);
  await page.getByRole("button", { name: "Pošalji link" }).click();
  await expect(page.getByTestId("reset-sent")).toHaveText(generic);

  await expect.poll(() => latestLinkFor(email, since), { timeout: 10000 }).not.toBeNull();
  const link = latestLinkFor(email, since)!;
  await page.goto(link);
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Nova lozinka", { exact: true }).fill(NEW);
  await page.getByLabel("Ponovite novu lozinku").fill(NEW);
  await page.getByRole("button", { name: "Sačuvaj novu lozinku" }).click();
  await expect(page.getByTestId("reset-done")).toContainText("Lozinka je promijenjena");

  // The same link cannot be used twice.
  await page.goto(link);
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Nova lozinka", { exact: true }).fill("treca-lozinka-2026z");
  await page.getByLabel("Ponovite novu lozinku").fill("treca-lozinka-2026z");
  await page.getByRole("button", { name: "Sačuvaj novu lozinku" }).click();
  await expect(page.getByTestId("reset-error")).toContainText("neispravan ili je istekao");

  // Old password refused, new password works.
  const login = (pw: string) =>
    page.evaluate(async ([e, p]) => {
      const tok = document.cookie.match(/csrftoken=([^;]+)/)![1];
      return (await fetch("/api/v1/auth/login/", { method: "POST", headers: { "Content-Type": "application/json", "X-CSRFToken": tok }, body: JSON.stringify({ email: e, password: p }) })).status;
    }, [email, pw] as const);
  expect(await login(OLD)).toBe(400);
  expect(await login(NEW)).toBe(200);
  await page.evaluate(async () => {
    const tok = document.cookie.match(/csrftoken=([^;]+)/)![1];
    await fetch("/api/v1/me/", { method: "DELETE", headers: { "Content-Type": "application/json", "X-CSRFToken": tok }, body: JSON.stringify({ password: "nova-lozinka-2026y" }) });
  });
});

// The test deletes its account itself; this also removes it when the test failed half-way.
test.afterAll(() => {
  spawnSync(`${BACKEND}/.venv/bin/python`, ["manage.py", "shell", "-c", `from apps.accounts.models import User; User.objects.filter(email="e2e-reset-${STAMP}@neurofocus.test").delete()`], { cwd: BACKEND });
});
