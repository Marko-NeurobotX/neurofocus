import { expect, test } from "@playwright/test";
import { playUntilDone, start, storedData } from "./helpers";

const KEY = "neurofocus:data:v3";

test("corrupted storage is never overwritten and can be recovered by choice", async ({ page }) => {
  await page.goto("/");
  await page.evaluate((k) => {
    localStorage.clear();
    localStorage.setItem(k, '{"sessions": [ {"id": "x"');
  }, KEY);
  await page.goto("/balance");
  await expect(page.getByText("Podaci se ne mogu pročitati")).toBeVisible();
  // A write attempt must not touch the stored text.
  await page.locator("label").filter({ hasText: /^Dosada$/ }).click();
  await page.getByRole("radio", { name: "Odoljeno" }).click();
  await page.getByRole("button", { name: "Zabilježi" }).click();
  await expect(page.getByText("Nije sačuvano")).toBeVisible();
  expect(await page.evaluate((k) => localStorage.getItem(k), KEY)).toBe('{"sessions": [ {"id": "x"');

  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Počni sa praznim podacima" }).click();
  await expect(page.getByText("Podaci se ne mogu pročitati")).toBeHidden();
  const backups = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("neurofocus:corrupt:")).map((k) => localStorage.getItem(k)));
  expect(backups).toEqual(['{"sessions": [ {"id": "x"']);
});

test("a full storage quota is reported and nothing is shown as saved", async ({ page }) => {
  await page.addInitScript((k) => {
    const orig = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key: string, value: string) {
      if (key === k && (window as unknown as { __full?: boolean }).__full) {
        throw new DOMException("full", "QuotaExceededError");
      }
      return orig.call(this, key, value);
    };
  }, KEY);
  await page.goto("/balance");
  await page.evaluate(() => ((window as unknown as { __full?: boolean }).__full = true));
  await page.locator("label").filter({ hasText: /^Dosada$/ }).click();
  await page.getByRole("radio", { name: "Odoljeno" }).click();
  await page.getByRole("textbox", { name: /Bilješka/ }).fill("ostaje na ekranu");
  await page.getByRole("button", { name: "Zabilježi" }).click();

  await expect(page.getByText(/Prostor za čuvanje u pregledaču je pun/)).toBeVisible();
  await expect(page.getByText("Nije sačuvano")).toBeVisible();
  await expect(page.getByText("Poriv je zabilježen.")).toBeHidden();
  await expect(page.getByRole("textbox", { name: /Bilješka/ })).toHaveValue("ostaje na ekranu");
  expect((await storedData(page))?.distractions ?? []).toHaveLength(0);

  // Space freed: the same submission now succeeds.
  await page.evaluate(() => ((window as unknown as { __full?: boolean }).__full = false));
  await page.getByRole("button", { name: "Zabilježi" }).click();
  await expect(page.getByText("Poriv je zabilježen.")).toBeVisible();
  expect((await storedData(page)).distractions).toHaveLength(1);
});

test("a change in one tab appears in the other without reload", async ({ context }) => {
  const a = await context.newPage();
  const b = await context.newPage();
  await a.goto("/balance");
  await b.goto("/balance");
  await expect(b.getByText("Dnevnik je prazan.").or(b.getByRole("heading", { name: "Dnevnik" }))).toBeVisible();
  await a.locator("label").filter({ hasText: /^Stres$/ }).click();
  await a.getByRole("radio", { name: "Popušteno" }).click();
  await a.getByRole("textbox", { name: /Bilješka/ }).fill("iz kartice A");
  await a.getByRole("button", { name: "Zabilježi" }).click();
  await expect(a.getByText("Poriv je zabilježen.")).toBeVisible();
  await expect(b.getByText("iz kartice A")).toBeVisible();
});

test("dynamic routes render without URL-data warnings", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  for (const path of ["/training/stroop", "/training/memory-grid", "/training/programs/balanced"]) {
    await page.goto(path, { waitUntil: "networkidle" });
    await expect(page.locator("h1").first()).toBeVisible();
  }
  expect(errors.filter((e) => e.includes("URL data"))).toEqual([]);
});

test("exercise results follow the v3 contract with input context", async ({ page }) => {
  await page.goto("/training/flanker");
  await start(page, /Početni/);
  await playUntilDone(page, async (p) => ((await p.locator('[aria-label="←"], [aria-label="→"]').first().getAttribute("aria-label")) === "←" ? "ArrowLeft" : "ArrowRight"));
  await expect(page.getByText("Šta ovo znači")).toBeVisible();
  const r = (await storedData(page)).exerciseResults[0];
  expect(r).toMatchObject({ schemaVersion: 3, taskVersion: 1, difficulty: { options: {} }, context: { inputMethod: "keyboard" } });
  expect(r.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  expect(r.context.timezone).toBeTruthy();
  expect(r.trials[0]).toMatchObject({ responseMode: "choice", scored: true, input: "keyboard" });
  expect(["correct", "incorrect", "timeout"]).toContain(r.trials[0].outcome);
});

test("Stroop buttons match the active colours", async ({ page }) => {
  await page.goto("/training/stroop");
  await start(page, /Početni/);
  await expect(page.locator("button[aria-disabled]")).toHaveCount(3);
  await page.goto("/training/stroop");
  await start(page, /Prilagodljivi/);
  await expect(page.locator("button[aria-disabled]")).toHaveCount(4); // adaptive starts with 4 inks
});

test("library glyphs are drawn and the welcome page describes all exercises", async ({ page }) => {
  await page.goto("/training");
  const cell = page.locator('a[href="/training/memory-grid"] [aria-hidden] span').first();
  expect((await cell.boundingBox())!.height).toBeGreaterThan(4);
  await page.goto("/");
  await expect(page.getByText(/Dvanaest kratkih vježbi/)).toBeVisible();
});
