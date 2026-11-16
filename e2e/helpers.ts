import { type Page, expect } from "@playwright/test";

/** Waits until the response pad accepts input (stimulus is live). */
export async function waitLive(page: Page, timeout = 8000) {
  await page.waitForFunction(() => [...document.querySelectorAll("button[aria-disabled]")].some((b) => b.getAttribute("aria-disabled") === "false"), null, { timeout });
}

/** Repeatedly reads the stimulus and answers until the result screen or practice summary appears. */
export async function playUntilDone(page: Page, answer: (page: Page) => Promise<string | null>, max = 400) {
  for (let i = 0; i < max; i++) {
    const done = await page.getByText(/Probni krug je završen|Šta ovo znači/).first().isVisible().catch(() => false);
    if (done) return i;
    try {
      await waitLive(page, 4000);
    } catch {
      continue;
    }
    const key = await answer(page);
    if (key) await page.keyboard.press(key);
    await page.waitForTimeout(40);
  }
  throw new Error("exercise did not finish");
}

export async function storedData(page: Page) {
  return page.evaluate(() => JSON.parse(localStorage.getItem("neurofocus:data:v3") ?? "null"));
}

export async function start(page: Page, level: RegExp, practice = false) {
  await page.getByRole("radio", { name: level }).check();
  await page.getByRole("button", { name: practice ? "Probni krug" : "Počni vježbu", exact: true }).first().click();
  await expect(page.getByText(/Pripremite se/)).toBeVisible();
}

/**
 * Registers through the API from the page's origin. Other e2e files register accounts too, so a 429 from the
 * 10/min auth throttle is waited out (Retry-After) instead of failing. Returns the final HTTP status.
 */
export async function registerAccount(page: Page, email: string, password: string, logout = false): Promise<number> {
  return page.evaluate(
    async ([e, p, out]) => {
      await fetch("/api/v1/auth/csrf/");
      const tok = () => document.cookie.match(/csrftoken=([^;]+)/)![1];
      for (let attempt = 0; attempt < 3; attempt++) {
        const res = await fetch("/api/v1/auth/register/", { method: "POST", headers: { "Content-Type": "application/json", "X-CSRFToken": tok() }, body: JSON.stringify({ email: e, password: p }) });
        if (res.status === 429) {
          await new Promise((r) => setTimeout(r, (Number(res.headers.get("Retry-After")) || 30) * 1000 + 500));
          continue;
        }
        if (out) await fetch("/api/v1/auth/logout/", { method: "POST", headers: { "X-CSRFToken": tok() } });
        return res.status;
      }
      return 429;
    },
    [email, password, logout] as const,
  );
}
