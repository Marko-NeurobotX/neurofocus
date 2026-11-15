import { expect, test } from "@playwright/test";
import { playUntilDone, start, storedData, waitLive } from "./helpers";

const flankerAnswer = async (page: import("@playwright/test").Page) => {
  const label = await page.locator('[aria-label="←"], [aria-label="→"]').first().getAttribute("aria-label");
  return label === "←" ? "ArrowLeft" : "ArrowRight";
};

test("library groups 12 exercises into 4 categories and lists programmes", async ({ page }) => {
  await page.goto("/training");
  for (const t of ["Pažnja i koncentracija", "Memorija i radna memorija", "Kognitivna kontrola", "Brzina obrade i fleksibilnost"]) {
    await expect(page.getByRole("heading", { name: t })).toBeVisible();
  }
  const hrefs = await page.locator('a[href^="/training/"]:not([href*="programs"])').evaluateAll((as) => [...new Set(as.map((a) => a.getAttribute("href")))]);
  expect(hrefs).toHaveLength(12);
  await expect(page.locator('a[href^="/training/programs/"]')).toHaveCount(4);
});

test("flanker: practice with feedback, full run, scored and persisted with trials", async ({ page }) => {
  await page.goto("/training/flanker");
  await start(page, /Početni/, true);
  await playUntilDone(page, flankerAnswer);
  await expect(page.getByText("Probni krug je završen")).toBeVisible();
  expect(await storedData(page).then((d) => d?.exerciseResults?.length ?? 0)).toBe(0); // practice is not saved

  await page.getByRole("button", { name: "Počni vježbu", exact: true }).first().click();
  await playUntilDone(page, flankerAnswer);
  await expect(page.getByText("Šta ovo znači")).toBeVisible();
  await expect(page.getByText("Efekat susjeda").first()).toBeVisible();
  const d = await storedData(page);
  const r = d.exerciseResults[0];
  expect(r.exerciseId).toBe("flanker");
  expect(r.configKey).toBe("flanker|default|beginner|-");
  expect(r.trials).toHaveLength(30);
  expect(r.accuracy).toBe(1);
  expect(r.trials.every((t: { rtMs: number }) => t.rtMs > 0)).toBe(true);
  expect(new Set(r.trials.map((t: { condition: string }) => t.condition))).toEqual(new Set(["congruent", "incongruent", "neutral"]));
});

test("pausing discards the trial in progress and the session still completes", async ({ page }) => {
  await page.goto("/training/flanker");
  await start(page, /Početni/);
  await waitLive(page);
  await page.getByRole("button", { name: "Pauza" }).click();
  await expect(page.getByRole("heading", { name: "Pauzirano" })).toBeVisible();
  // Tab hidden while paused must not break anything.
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await page.getByRole("button", { name: "Nastavi" }).click();
  await playUntilDone(page, flankerAnswer);
  const r = (await storedData(page)).exerciseResults[0];
  expect(r.interruptions).toBe(1);
  expect(r.trials).toHaveLength(30);
});

test("hiding the tab pauses the exercise", async ({ page }) => {
  await page.goto("/training/go-no-go");
  await start(page, /Početni/);
  await waitLive(page);
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(page.getByText(/napustili karticu/)).toBeVisible();
});

test("stroop: timed option changes the configuration key; trials balanced", async ({ page }) => {
  await page.goto("/training/stroop");
  await page.getByRole("switch", { name: "Vremenski izazov" }).click();
  await start(page, /Početni/);
  const inkToKey: Record<string, string> = { "var(--stroop-red)": "1", "var(--stroop-blue)": "2", "var(--stroop-green)": "3" };
  await playUntilDone(page, async (p) => {
    const ink = await p.locator("span.font-bold").first().evaluate((el) => (el as HTMLElement).style.color);
    return inkToKey[ink] ?? "1";
  });
  await expect(page.getByText("Efekat ometanja").first()).toBeVisible();
  const r = (await storedData(page)).exerciseResults[0];
  expect(r.configKey).toBe("stroop|default|beginner|timed=true");
  expect(r.difficulty.params.deadlineMs).toBe(2000);
  const counts = r.trials.reduce((acc: Record<string, number>, t: { condition: string }) => ({ ...acc, [t.condition]: (acc[t.condition] ?? 0) + 1 }), {});
  expect(counts).toEqual({ congruent: 8, incongruent: 8, neutral: 8 });
});

test("memory grid forward: span procedure ends after two failures at a length", async ({ page }) => {
  await page.goto("/training/memory-grid");
  await page.getByRole("radio", { name: "Redom" }).click();
  await start(page, /Početni/);
  for (let trial = 0; trial < 12; trial++) {
    if (await page.getByText("Šta ovo znači").isVisible()) break;
    // Record the lit sequence during presentation.
    const seq: number[] = await page.evaluate(async () => {
      const cells = () => [...document.querySelectorAll('[role=group] button')];
      const out: number[] = [];
      const t0 = performance.now();
      while (performance.now() - t0 < 15000) {
        const lit = cells().findIndex((b) => b.className.includes("bg-[var(--stim-lit)]"));
        if (lit > -1 && out.at(-1) !== lit) out.push(lit);
        if (cells().length && !(cells()[0] as HTMLButtonElement).disabled) return out;
        await new Promise((r) => setTimeout(r, 30));
      }
      return out;
    });
    const fail = seq.length >= 4; // succeed up to length 3, then fail
    const cells = page.locator("[role=group] button");
    const order = fail ? [...seq].reverse() : seq;
    for (const i of order) await cells.nth(i).dispatchEvent("pointerdown");
    // Start watching the next presentation immediately (it begins after the feedback).
    await page.waitForTimeout(150);
  }
  await expect(page.getByText("Šta ovo znači")).toBeVisible();
  const r = (await storedData(page)).exerciseResults[0];
  expect(r.metrics.span).toBe(3);
  expect(r.trials.map((t: { level: number }) => t.level)).toEqual([2, 2, 3, 3, 4, 4]);
});

test("rule shift: unannounced shift produces perseverative errors", async ({ page }) => {
  await page.goto("/training/rule-shift");
  await start(page, /Srednji/);
  // Always sort by colour: first category succeeds, then every error is perseverative.
  await playUntilDone(page, async (p) => {
    const recs = await p.evaluate(() => document.querySelector("[aria-live=polite] svg path")?.getAttribute("fill"));
    const tone = Number(/tone-(\d)/.exec(recs ?? "")?.[1] ?? 0);
    return String([3, 2, 6, 1].indexOf(tone) + 1);
  });
  await expect(page.getByText("Zadržavanje starog pravila").first()).toBeVisible();
  const r = (await storedData(page)).exerciseResults[0];
  expect(r.metrics.categories).toBe(1);
  expect(r.metrics.perseverativeErrors).toBe(40);
});

test("programme: starting Dnevni fokus opens the first step with locked difficulty", async ({ page }) => {
  await page.goto("/training/programs/daily-focus");
  await page.getByRole("button", { name: "Započni program" }).click();
  await expect(page).toHaveURL(/\/training\/flanker/);
  await expect(page.getByText(/Korak 1 od 3 programa „Dnevni fokus“/)).toBeVisible();
  await expect(page.getByRole("radio", { name: /Srednji/ })).toBeChecked();
  await expect(page.getByRole("radio", { name: /Početni/ })).toBeDisabled();
});

test("science page: every reference links to its DOI and hash opens the exercise", async ({ page }) => {
  await page.goto("/science#n-back");
  await expect(page.locator("details#n-back")).toHaveAttribute("open", "");
  const dois = await page.locator('a[href^="https://doi.org/"]').evaluateAll((as) => [...new Set(as.map((a) => a.getAttribute("href")))]);
  expect(dois.length).toBe(32);
  expect(dois).toContain("https://doi.org/10.1037/h0054651");
});

test("v1 data migrates to schema v3 on first load", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem(
      "neurofocus:data:v1",
      JSON.stringify({
        profile: { name: "Ana", goals: ["study"], onboardedAt: "2026-10-01T10:00:00.000Z" },
        preferences: { theme: "system" },
        sessions: [],
        distractions: [],
        exerciseResults: [{ id: "e1", source: "user", exerciseId: "stroop", completedAt: "2026-10-02T10:00:00.000Z", score: 92, accuracy: 0.92, details: { congruentRt: 600, incongruentRt: 700 } }],
      }),
    );
  });
  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { name: /Ana/ })).toBeVisible();
  const d = await storedData(page);
  expect(d.exerciseResults[0]).toMatchObject({ schemaVersion: 3, configKey: "stroop|legacy|v1|-", metrics: { rtIncongruent: 700 } });
  // The legacy key stays as a backup; it is never deleted automatically.
  expect(await page.evaluate(() => localStorage.getItem("neurofocus:data:v1"))).not.toBeNull();
});

test("patterns-instead-of-colours preference reaches exercises", async ({ page }) => {
  await page.goto("/settings");
  await page.getByRole("switch", { name: "Uzorci umjesto boja u vježbama" }).click();
  await page.goto("/training/visual-search");
  await expect(page.getByText("Uzorci umjesto boja su uključeni")).toBeVisible();
  await start(page, /Početni/);
  await waitLive(page);
  const fills = await page.locator("[aria-live=polite] svg path").evaluateAll((ps) => ps.map((p) => p.getAttribute("fill")));
  expect(fills.some((f) => f?.startsWith("var(--tone"))).toBe(false);
});

test("reduced motion removes transitions", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/training");
  const d = await page.locator("a[href='/science']").evaluate((el) => getComputedStyle(el).transitionDuration);
  expect(d.split(",").every((x) => parseFloat(x) === 0)).toBe(true);
});

test("@mobile layouts have no horizontal overflow", async ({ page }) => {
  for (const path of ["/training", "/training/task-switching", "/science", "/training/programs/balanced", "/insights"]) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, path).toBeLessThanOrEqual(0);
  }
  await page.goto("/training/symbol-matching");
  await start(page, /Početni/);
  await waitLive(page);
  await page.getByRole("button", { name: /Isto/ }).tap();
  await expect(page.locator("text=/\\d+ s/").first()).toBeVisible();
});

test("@mobile every exercise page and the largest running screens fit the phone", async ({ page }) => {
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  const ids = ["stroop", "visual-search", "sustained-attention", "memory-grid", "n-back", "sequence-recall", "go-no-go", "task-switching", "flanker", "symbol-matching", "rule-shift", "pattern-recognition"];
  for (const path of [...ids.map((id) => `/training/${id}`), "/account/reset", "/account"]) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    expect(await overflow(), path).toBeLessThanOrEqual(0);
  }
  // 5 × 5 grid at the advanced level, while it is shown and answered.
  await page.goto("/training/memory-grid");
  await start(page, /Napredni/);
  await page.locator("[role=group] button").first().waitFor();
  expect(await overflow(), "memory grid 5 × 5").toBeLessThanOrEqual(0);
  const cell = await page.locator("[role=group] button").first().boundingBox();
  expect(cell!.width, "grid cell is a usable touch target").toBeGreaterThanOrEqual(44);
  // The 3 × 3 matrix with six answer options.
  await page.goto("/training/pattern-recognition");
  await start(page, /Napredni/);
  await waitLive(page, 10_000);
  expect(await overflow(), "pattern matrix").toBeLessThanOrEqual(0);
  await expect(page.getByRole("button", { name: /6/ }).first()).toBeInViewport();
});
