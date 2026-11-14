/* eslint-disable @typescript-eslint/no-require-imports */
/**
 * Visual QA screenshots: node scripts/screenshots.cjs <outDir> [baseUrl]
 * Captures key routes at desktop / tablet / mobile, for a new user and for a
 * returning user who has played two exercises and logged a focus session.
 */
const { chromium, devices } = require("@playwright/test");
const out = process.argv[2];
const base = process.argv[3] ?? "http://localhost:3000";
const routes = ["/", "/onboarding", "/dashboard", "/training", "/training/stroop", "/focus", "/balance", "/insights", "/settings"];
const sizes = [
  { name: "desktop", ctx: { viewport: { width: 1280, height: 860 } } },
  { name: "tablet", ctx: { viewport: { width: 768, height: 1024 } } },
  { name: "mobile", ctx: { ...devices["Pixel 7"] } },
];

async function playFlanker(page) {
  await page.goto(base + "/training/flanker");
  await page.getByRole("radio", { name: /Početni/ }).check();
  await page.getByRole("button", { name: /Počni vježbu/ }).first().click();
  for (let i = 0; i < 4000; i++) {
    if (await page.getByText("Šta ovo znači").isVisible().catch(() => false)) break;
    const live = await page.evaluate(() => [...document.querySelectorAll("button[aria-disabled]")].some((b) => b.getAttribute("aria-disabled") === "false"));
    if (!live) { await page.waitForTimeout(30); continue; }
    const l = await page.locator('[aria-label="←"], [aria-label="→"]').first().getAttribute("aria-label");
    await page.waitForTimeout(260 + (i % 4) * 45);
    await page.keyboard.press(i % 11 === 5 ? (l === "←" ? "ArrowRight" : "ArrowLeft") : l === "←" ? "ArrowLeft" : "ArrowRight");
  }
}

(async () => {
  const browser = await chromium.launch();
  // Returning-user state, captured once and reused.
  const seedCtx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
  const seedPage = await seedCtx.newPage();
  await playFlanker(seedPage);
  await seedPage.waitForTimeout(800);
  await playFlanker(seedPage);
  await seedPage.waitForTimeout(800);
  const returning = await seedPage.evaluate(() => Object.fromEntries(Object.keys(localStorage).map((k) => [k, localStorage.getItem(k)])));
  await seedCtx.close();

  for (const user of ["new", "returning"]) {
    for (const s of sizes) {
      for (const dark of user === "new" ? [false, true] : [false]) {
        if (dark && s.name === "tablet") continue;
        const ctx = await browser.newContext({ ...s.ctx, colorScheme: dark ? "dark" : "light" });
        const page = await ctx.newPage();
        await page.addInitScript(({ state, dark }) => {
          if (sessionStorage.getItem("seeded")) return;
          sessionStorage.setItem("seeded", "1");
          localStorage.clear();
          for (const [k, v] of Object.entries(state)) localStorage.setItem(k, v);
          if (dark) {
            const key = "neurofocus:data:v3";
            const d = JSON.parse(localStorage.getItem(key) ?? '{"preferences":{}}');
            d.preferences = { ...(d.preferences ?? {}), theme: "dark" };
            localStorage.setItem(key, JSON.stringify(d));
            localStorage.setItem("neurofocus:prefs", JSON.stringify({ theme: "dark" }));
          }
        }, { state: user === "returning" ? returning : {}, dark });
        for (const r of user === "new" ? routes : ["/dashboard", "/training", "/training/flanker", "/insights"]) {
          await page.goto(base + r, { waitUntil: "networkidle" });
          await page.waitForTimeout(600);
          const name = `${user}-${s.name}${dark ? "-dark" : ""}${r === "/" ? "-home" : r.replace(/\//g, "-")}.jpg`;
          await page.screenshot({ path: `${out}/${name}`, fullPage: true, type: "jpeg", quality: 70 });
        }
        await ctx.close();
      }
    }
  }
  await browser.close();
  console.log("done");
})();
