import { describe, expect, it } from "vitest";
import {
  elapsedMs,
  isComplete,
  logInterruption,
  longestStretchSeconds,
  pauseFocus,
  remainingMs,
  resumeFocus,
  startFocus,
  toRecords,
} from "@/lib/focus/timer";

const T0 = 1_750_000_000_000;
const min = (n: number) => n * 60_000;

describe("focus timer", () => {
  it("derives elapsed time from timestamps", () => {
    const f = startFocus("s1", "  Read  ", 25, T0);
    expect(f.goal).toBe("Read");
    expect(elapsedMs(f, T0 + min(10))).toBe(min(10));
    expect(remainingMs(f, T0 + min(10))).toBe(min(15));
  });

  it("does not count paused time", () => {
    let f = startFocus("s1", "", 25, T0);
    f = pauseFocus(f, T0 + min(5));
    expect(elapsedMs(f, T0 + min(20))).toBe(min(5));
    f = resumeFocus(f, T0 + min(20));
    expect(elapsedMs(f, T0 + min(22))).toBe(min(7));
  });

  it("pausing twice or resuming while running is a no-op", () => {
    const f = startFocus("s1", "", 25, T0);
    expect(resumeFocus(f, T0 + 1000)).toBe(f);
    const p = pauseFocus(f, T0 + min(1));
    expect(pauseFocus(p, T0 + min(3))).toBe(p);
  });

  it("caps at the planned duration and reports completion", () => {
    const f = startFocus("s1", "", 15, T0);
    expect(isComplete(f, T0 + min(14))).toBe(false);
    expect(isComplete(f, T0 + min(15))).toBe(true);
    expect(elapsedMs(f, T0 + min(40))).toBe(min(15));
    expect(resumeFocus(pauseFocus(f, T0 + min(16)), T0 + min(17)).runningSince).toBeNull();
  });

  it("records interruptions at the focused offset, not wall-clock offset", () => {
    let f = startFocus("s1", "", 25, T0);
    f = pauseFocus(f, T0 + min(2));
    f = resumeFocus(f, T0 + min(10));
    f = logInterruption(f, "d1", "phone-urge", T0 + min(11));
    expect(f.interruptions[0].offsetSeconds).toBe(180);
  });

  it("builds session and distraction records", () => {
    let f = startFocus("s1", "Essay", 25, T0);
    f = logInterruption(f, "d1", "notification", T0 + min(4), "mail");
    const { session, interruptions } = toRecords(f, T0 + min(10), "good");
    expect(session).toMatchObject({ id: "s1", focusedSeconds: 600, status: "ended-early", rating: "good", source: "user" });
    expect(interruptions[0]).toMatchObject({ sessionId: "s1", kind: "interruption", note: "mail", offsetSeconds: 240 });
    expect(toRecords(f, T0 + min(30)).session.status).toBe("completed");
  });

  it("finds the longest uninterrupted stretch", () => {
    expect(longestStretchSeconds([], 1500)).toBe(1500);
    expect(longestStretchSeconds([300, 1200], 1500)).toBe(900);
    expect(longestStretchSeconds([1400, 100], 1500)).toBe(1300);
  });
});
