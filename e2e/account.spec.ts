import { expect, test } from "@playwright/test";

/**
 * Account flow against a running Django backend (neurofocus-backend on :8000,
 * reached through the Next.js /api rewrite). Skipped unless E2E_BACKEND=1.
 * Creates a throwaway account and deletes it again at the end.
 */
test.skip(!process.env.E2E_BACKEND, "needs the Django backend: E2E_BACKEND=1");

test("register → upload local data → sync → logout → login → delete account", async ({ page }) => {
  const email = `e2e-${Date.now()}@neurofocus.test`;
  const password = "e2e-lozinka-dovoljno-duga";

  // One local record made without an account.
  await page.goto("/balance");
  await page.getByText("Dosada", { exact: true }).click();
  await page.getByRole("radio", { name: "Odoljeno" }).click();
  await page.getByRole("button", { name: "Zabilježi" }).click();
  await expect(page.getByText("Dnevnik je prazan")).toHaveCount(0);

  await page.goto("/account");
  await page.getByRole("tab", { name: "Registracija" }).click();
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Lozinka", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Napravi nalog" }).click();
  await expect(page.getByText(`Prijavljeni ste kao ${email}`)).toBeVisible();

  await page.getByRole("button", { name: "Prenesi na nalog" }).click();
  await expect(page.getByText("Preneseno: 1.")).toBeVisible();

  // The session is an HttpOnly cookie; nothing secret is readable from the page.
  expect(await page.evaluate(() => document.cookie.includes("sessionid"))).toBe(false);

  // A record made while signed in goes to the server, not to localStorage.
  await page.goto("/balance");
  await page.getByText("Stres", { exact: true }).click();
  await page.getByRole("radio", { name: "Popušteno" }).click();
  await page.getByRole("button", { name: "Zabilježi" }).click();
  await expect
    .poll(async () => page.evaluate(async () => (await (await fetch("/api/v1/distractions/")).json()).count))
    .toBe(2);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("neurofocus:data:v3") ?? "{}").distractions.length)).toBe(1);

  await page.goto("/account");
  await page.getByRole("button", { name: "Odjavi se" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);

  await page.goto("/account");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Lozinka", { exact: true }).fill("pogresna-lozinka");
  await page.getByRole("button", { name: "Prijavi se" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Pogrešan email ili lozinka." })).toBeVisible();
  await page.getByLabel("Lozinka", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Prijavi se" }).click();
  await expect(page).toHaveURL(/\/dashboard$/); // local data was already uploaded, so no offer to show

  await page.goto("/account");
  await page.getByRole("button", { name: "Obriši nalog…" }).click();
  await page.locator("#delete-pw").fill(password);
  await page.getByRole("button", { name: "Trajno obriši" }).click();
  await expect(page).toHaveURL(/\/$/);
  expect(await page.evaluate(async () => (await fetch("/api/v1/me/")).status)).toBe(403);
});
