import type { InputSource, ResultContext } from "@/domain/types";

export const APP_VERSION = "0.3.0";

/** Dominant input: the source behind ≥ 80 % of responses, else "mixed". */
export function dominantInput(counts: Partial<Record<InputSource, number>>): ResultContext["inputMethod"] {
  const entries = Object.entries(counts).filter(([, n]) => (n ?? 0) > 0) as [InputSource, number][];
  const total = entries.reduce((s, [, n]) => s + n, 0);
  if (total === 0) return "none";
  const [top, n] = entries.sort((a, b) => b[1] - a[1])[0];
  return n / total >= 0.8 ? top : "mixed";
}

/** Snapshot of the environment a result was recorded in (browser only). */
export function captureContext(inputs: Partial<Record<InputSource, number>>, now = new Date()): ResultContext {
  return {
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    tzOffsetMinutes: -now.getTimezoneOffset(),
    locale: navigator.language,
    inputMethod: dominantInput(inputs),
    viewport: { width: window.innerWidth, height: window.innerHeight },
    devicePixelRatio: window.devicePixelRatio,
    reducedMotion: window.matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.dataset.motion === "reduce",
    userAgent: navigator.userAgent,
    appVersion: APP_VERSION,
  };
}

/** Input source of a pointer or keyboard event. */
export function inputOf(e: { pointerType?: string } | KeyboardEvent): InputSource {
  if ("pointerType" in e && e.pointerType) {
    return e.pointerType === "touch" ? "touch" : e.pointerType === "pen" ? "pen" : "mouse";
  }
  return "keyboard";
}
