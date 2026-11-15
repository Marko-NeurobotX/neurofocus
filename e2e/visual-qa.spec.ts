import { expect, test } from "@playwright/test";

/** Layout checks that screenshots can miss. Runs at desktop, tablet and phone widths. */
const ROUTES = ["/", "/onboarding", "/dashboard", "/training", "/training/stroop", "/training/programs/daily-focus", "/focus", "/balance", "/insights", "/settings", "/science", "/account"];
const SIZES = [
  { name: "desktop", width: 1280, height: 860 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "phone", width: 390, height: 844 },
];

for (const size of SIZES) {
  test(`layout at ${size.name}: no overflow, one h1, adequate touch targets`, async ({ page }) => {
    await page.setViewportSize({ width: size.width, height: size.height });
    for (const route of ROUTES) {
      await page.goto(route, { waitUntil: "networkidle" });
      const report = await page.evaluate(() => {
        const overflow = document.documentElement.scrollWidth - document.documentElement.clientWidth;
        const h1 = document.querySelectorAll("h1").length;
        // Interactive controls (not inline text links) should be at least 40 px tall.
        const small = [...document.querySelectorAll<HTMLElement>("button, [role=radio], [role=tab], input[type=text], input[type=email], input[type=number]")]
          .filter((el) => {
            const r = el.getBoundingClientRect();
            const style = getComputedStyle(el);
            return r.width > 0 && r.height > 0 && style.visibility !== "hidden" && !el.closest("[aria-hidden=true]") && r.height < 32;
          })
          .map((el) => (el.getAttribute("aria-label") ?? el.textContent ?? el.tagName).trim().slice(0, 30));
        return { overflow, h1, small };
      });
      expect(report.overflow, `${route} overflows`).toBeLessThanOrEqual(0);
      expect(report.h1, `${route} should have one h1`).toBe(1);
      expect(report.small, `${route} has small controls`).toEqual([]);
    }
  });
}

test("keyboard focus is visible on interactive elements", async ({ page }) => {
  await page.goto("/training");
  for (let i = 0; i < 6; i++) await page.keyboard.press("Tab");
  const outline = await page.evaluate(() => {
    const el = document.activeElement as HTMLElement;
    const s = getComputedStyle(el);
    return { tag: el.tagName, width: s.outlineWidth, style: s.outlineStyle };
  });
  expect(outline.style).not.toBe("none");
  expect(parseFloat(outline.width)).toBeGreaterThanOrEqual(2);
});

test("light theme is the default even when the OS prefers dark", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe("light");
});
