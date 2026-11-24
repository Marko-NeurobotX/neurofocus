// Captures the presentation screenshots from the running application (production build: `next build && next start`
// on :3000, so no development overlay; Django on :8000)
// with the SYNTHETIC demo dataset loaded (manage.py seed_demo). Run from the frontend repository:
//   node docs/university-presentation/tools/capture-screenshots.mjs
// Passwords are read at run time from the backend's local, git-ignored files and are never written anywhere.
// The only data it adds: one short Flanker session on the demo account demo-01, for the result screen.
import { chromium } from "@playwright/test";
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(HERE, "../screenshots");
const BACKEND = resolve(HERE, "../../../../neurofocus-backend");
const APP = "http://localhost:3000";
const ADMIN = "http://localhost:8000";
const DEMO_EMAIL = "demo-01@demo.neurofocus.test";

const env = Object.fromEntries(
  readFileSync(`${BACKEND}/.env`, "utf8").split("\n").filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).replace(/^["']|["']$/g, "")]),
);
const demoPassword = /Lozinka[^:]*:\s*(\S+)/.exec(readFileSync(`${BACKEND}/var/demo/demo-credentials.txt`, "utf8"))[1];
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();
const newContext = () => browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, locale: "sr-Latn-ME", colorScheme: "light", reducedMotion: "reduce" });
const shots = [];
async function shot(page, name, opts = {}) {
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.waitForTimeout(opts.wait ?? 600);
  const path = `${OUT}/${name}.png`;
  if (opts.locator) await opts.locator.screenshot({ path });
  else await page.screenshot({ path, fullPage: !!opts.fullPage });
  shots.push(name);
  console.log("✓", name);
}
/** Scrolls so that the element is at the top of the viewport (the page scrolls the window). */
async function top(page, locator) {
  await locator.evaluate((el) => el.scrollIntoView({ block: "start" }));
  await page.evaluate(() => window.scrollBy(0, -24));
}
const live = (page, timeout = 10_000) =>
  page.waitForFunction(() => [...document.querySelectorAll("button[aria-disabled]")].some((b) => b.getAttribute("aria-disabled") === "false"), null, { timeout });

// ---- Guest: welcome, onboarding, sign-in / registration ----
{
  const ctx = await newContext();
  const page = await ctx.newPage();
  await page.goto(`${APP}/`);
  await shot(page, "01-dobrodoslica");
  await page.goto(`${APP}/onboarding`);
  await shot(page, "02-uvodni-koraci");
  await page.goto(`${APP}/account`);
  await shot(page, "03-prijava-i-registracija");
  await ctx.close();
}

// ---- Demo account demo-01 (synthetic) ----
{
  const ctx = await newContext();
  const page = await ctx.newPage();
  await page.goto(`${APP}/`);
  const status = await page.evaluate(async ([e, p]) => {
    await fetch("/api/v1/auth/csrf/");
    const tok = document.cookie.match(/csrftoken=([^;]+)/)[1];
    return (await fetch("/api/v1/auth/login/", { method: "POST", headers: { "Content-Type": "application/json", "X-CSRFToken": tok }, body: JSON.stringify({ email: e, password: p }) })).status;
  }, [DEMO_EMAIL, demoPassword]);
  if (status !== 200) throw new Error(`demo login failed: ${status}`);

  await page.goto(`${APP}/dashboard`);
  await page.getByTestId("account-overview").waitFor({ timeout: 20_000 }).catch(() => {});
  await shot(page, "04-kontrolna-tabla", { wait: 1500 });
  await shot(page, "04b-kontrolna-tabla-cijela", { fullPage: true, wait: 300 });
  await top(page, page.getByText("Vaš napredak").first());
  await shot(page, "04c-kontrolna-tabla-napredak", { wait: 800 });

  await page.goto(`${APP}/training`);
  await shot(page, "05-biblioteka-12-vjezbi", { fullPage: true });
  await shot(page, "05b-biblioteka-vjezbi", {});

  for (const [id, name] of [["stroop", "06-vjezba-stroop"], ["memory-grid", "07-vjezba-memorijska-mreza"], ["symbol-matching", "08-vjezba-podudaranje-simbola"]]) {
    await page.goto(`${APP}/training/${id}`);
    await shot(page, name);
  }

  // Exercises in progress (left unfinished: nothing is saved).
  await page.goto(`${APP}/training/stroop`);
  await page.getByRole("radio", { name: /Srednji/ }).check();
  await page.getByRole("button", { name: "Počni vježbu", exact: true }).first().click();
  // Wait for an incongruent trial (word ≠ ink colour), the point of the task.
  for (let i = 0; i < 30; i++) {
    await live(page);
    const incongruent = await page.evaluate(() => {
      const names = { CRVENA: "red", PLAVA: "blue", ZELENA: "green", "ŽUTA": "yellow" };
      const el = [...document.querySelectorAll("main span")].find((n) => n.textContent.trim() in names);
      if (!el) return false;
      const rgb = getComputedStyle(el).color;
      const root = getComputedStyle(document.documentElement);
      const probe = document.body.appendChild(document.createElement("span"));
      const ink = Object.values(names).find((c) => { probe.style.color = root.getPropertyValue(`--stroop-${c}`).trim(); return getComputedStyle(probe).color === rgb; });
      probe.remove();
      return !!ink && names[el.textContent.trim()] !== ink;
    });
    if (incongruent) break;
    await page.keyboard.press(String((i % 4) + 1));
  }
  await shot(page, "09-vjezba-u-toku-stroop", { wait: 80 });

  await page.goto(`${APP}/training/memory-grid`);
  await page.getByRole("radio", { name: "Redom" }).click();
  await page.getByRole("radio", { name: /Srednji/ }).check();
  await page.getByRole("button", { name: "Počni vježbu", exact: true }).first().click();
  await page.waitForFunction(() => [...document.querySelectorAll("[role=group] button")].some((b) => b.className.includes("bg-[var(--stim-lit)]")), null, { timeout: 15_000 });
  await shot(page, "10-vjezba-u-toku-memorijska-mreza", { wait: 50 });

  // A complete Flanker session (beginner, answered correctly) → result screen with the server's verification.
  await page.goto(`${APP}/training/flanker`);
  await page.getByRole("radio", { name: /Početni/ }).check();
  await page.getByRole("button", { name: "Počni vježbu", exact: true }).first().click();
  for (let i = 0; i < 300; i++) {
    if (await page.getByText("Šta ovo znači").first().isVisible().catch(() => false)) break;
    try {
      await live(page, 4000);
    } catch {
      continue;
    }
    const label = await page.locator('[aria-label="←"], [aria-label="→"]').first().getAttribute("aria-label").catch(() => null);
    // Human pace: answer 330–650 ms after the stimulus appears; one deliberate error.
    await page.waitForTimeout(330 + Math.round(Math.random() * 320));
    const right = label === "→";
    if (label) await page.keyboard.press((i === 17 ? !right : right) ? "ArrowRight" : "ArrowLeft");
  }
  await page.getByTestId("result-verification").locator("[data-verification=verified]").waitFor({ timeout: 20_000 });
  await shot(page, "11-rezultat-vjezbe");
  await shot(page, "12-rezultat-detalji-proba", { fullPage: true });

  await page.goto(`${APP}/insights`);
  await page.getByTestId("account-analytics").waitFor({ timeout: 20_000 });
  await page.getByRole("tab", { name: "30 dana" }).or(page.getByRole("radio", { name: "30 dana" })).or(page.getByRole("button", { name: "30 dana" })).first().click();
  await page.waitForTimeout(1500);
  await top(page, page.getByText("Analitika naloga").first());
  await shot(page, "13-licna-analitika", { wait: 1200 });
  await page.getByLabel("Vježba").first().selectOption({ label: "Stroop izazov" });
  await page.waitForTimeout(2000);
  await top(page, page.getByText("Istorija vježbi").first());
  await shot(page, "13c-istorija-vjezbi", { wait: 800 });
  await top(page, page.getByText("Trend na jednoj postavci").first());
  await shot(page, "13d-trend-iste-postavke", { wait: 1200 });
  await top(page, page.getByText("Obrasci ometanja").first());
  await shot(page, "13e-obrasci-ometanja", { wait: 800 });
  await shot(page, "13b-licna-analitika-cijela", { fullPage: true, wait: 300 });

  await page.goto(`${APP}/focus`);
  await shot(page, "14-fokus");
  await page.goto(`${APP}/balance`);
  await shot(page, "15-digitalni-balans");

  // The browsable API from Django itself (its static files are not proxied by Next); same session cookie.
  await page.goto(`${ADMIN}/api/v1/analytics/overview/?tz=Europe/Podgorica`);
  await shot(page, "22-api-odgovor-analitika");
  await ctx.close();
}

// ---- Django Unfold administration ----
{
  const ctx = await newContext();
  const page = await ctx.newPage();
  await page.goto(`${ADMIN}/admin/login/`);
  await page.locator("input[name=username]").fill(env.DEV_ADMIN_EMAIL);
  await page.locator("input[name=password]").fill(env.DEV_ADMIN_PASSWORD);
  await page.locator("form [type=submit]").first().click();
  await page.waitForURL(`${ADMIN}/admin/`);

  await page.goto(`${ADMIN}/admin/?range=30`);
  await shot(page, "16-admin-pregled", { wait: 1500 });
  // Full overview down to, but not including, the per-exercise table and "Nedavne registracije"
  // (that card lists e-mail addresses, which may include accounts outside the demo set).
  const cut = await page.getByText("Rezultati po vježbi (tabela)").first().evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
  await page.screenshot({ path: `${OUT}/16c-admin-pregled-grafikoni.png`, fullPage: true, clip: { x: 0, y: 0, width: 1440, height: Math.round(cut - 40) } });
  shots.push("16c-admin-pregled-grafikoni");
  await page.goto(`${ADMIN}/admin/accounts/user/?q=demo.neurofocus.test`);
  await shot(page, "17-admin-korisnici");
  await page.goto(`${ADMIN}/admin/exercises/exerciseresult/?q=demo.neurofocus.test`);
  await shot(page, "18-admin-rezultati-vjezbi");
  const first = page.locator("#result_list tbody tr a").first();
  await first.click();
  await page.waitForLoadState("networkidle");
  await shot(page, "19-admin-rezultat-detalji");
  const trials = page.locator("[id$=trials-group]").first();
  await top(page, trials);
  await shot(page, "19b-admin-probe-rezultata", { wait: 600 });
  await page.goto(`${ADMIN}/admin/analytics/focussession/`);
  await shot(page, "20-admin-fokus-sesije");
  await page.goto(`${ADMIN}/api/docs/`);
  await page.locator(".opblock").first().waitFor({ timeout: 20_000 });
  await shot(page, "21-api-dokumentacija", { wait: 1000 });
  await ctx.close();
}

await browser.close();
console.log(`${shots.length} screenshots in ${OUT}`);
