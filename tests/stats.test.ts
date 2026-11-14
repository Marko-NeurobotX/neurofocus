import { describe, expect, it } from "vitest";
import { getDemoData } from "@/data/fixtures/demo";
import type { DistractionEvent, FocusSession } from "@/domain/types";
import { me } from "@/i18n/messages/me";
import { dayKey, formatClock, lastNDays } from "@/lib/dates";
import { focusMinutesByDay, originShare, peakWindow, resistedPercent, triggerCounts } from "@/lib/stats";
import { deepMerge } from "@/lib/utils";

const session = (over: Partial<FocusSession>): FocusSession => ({
  id: "x", source: "user", goal: "", plannedMinutes: 25, startedAt: new Date().toISOString(),
  endedAt: new Date().toISOString(), focusedSeconds: 1500, status: "completed", ...over,
});
const urge = (over: Partial<DistractionEvent>): DistractionEvent => ({
  id: "u", source: "user", kind: "urge", at: new Date().toISOString(), trigger: "boredom", ...over,
});

describe("stats", () => {
  it("splits focus minutes by source", () => {
    const days = lastNDays(3);
    const buckets = focusMinutesByDay(
      [session({}), session({ source: "demo", focusedSeconds: 600 })],
      days,
    );
    expect(buckets.at(-1)).toMatchObject({ mine: 25, demo: 10 });
    expect(buckets[0]).toMatchObject({ mine: 0, demo: 0 });
  });

  it("ranks triggers and computes shares", () => {
    const events = [urge({ trigger: "notification" }), urge({}), urge({}), urge({ source: "demo" })];
    expect(triggerCounts(events)[0]).toEqual({ trigger: "boredom", mine: 2, demo: 1, total: 3 });
    expect(originShare(events)).toEqual({ internal: 75, external: 25 });
  });

  it("finds the peak window and resisted share", () => {
    const at = (h: number) => { const d = new Date(); d.setHours(h); return d.toISOString(); };
    const events = [urge({ at: at(20), outcome: "resisted" }), urge({ at: at(21), outcome: "gave-in" }), urge({ at: at(9), outcome: "resisted" })];
    expect(peakWindow(events)).toBe("evening");
    expect(resistedPercent(events)).toBe(67);
    expect(resistedPercent([])).toBeNull();
  });
});

describe("demo fixtures", () => {
  it("are deterministic, labelled demo, and never on today", () => {
    const now = new Date();
    const a = getDemoData(now);
    expect(a.sessions.length).toBeGreaterThan(10);
    expect([...a.sessions, ...a.distractions, ...a.exerciseResults].every((r) => r.source === "demo")).toBe(true);
    expect(a.sessions.some((s) => dayKey(s.startedAt) === dayKey(now))).toBe(false);
  });
});

describe("helpers", () => {
  it("formats clocks", () => {
    expect(formatClock(1500)).toBe("25:00");
    expect(formatClock(59.2)).toBe("1:00");
    expect(formatClock(3725)).toBe("1:02:05");
  });
  it("pluralises Montenegrin counts", () => {
    expect(me.common.sessions(1)).toBe("1 sesija");
    expect(me.common.sessions(3)).toBe("3 sesije");
    expect(me.common.sessions(5)).toBe("5 sesija");
    expect(me.common.sessions(21)).toBe("21 sesija");
    expect(me.common.sessions(12)).toBe("12 sesija");
  });
  it("deep-merges partial dictionaries", () => {
    expect(deepMerge({ a: { b: 1, c: 2 }, d: 3 }, { a: { b: 9 } })).toEqual({ a: { b: 9, c: 2 }, d: 3 });
  });
});

import { recommendExercise } from "@/lib/recommend";

describe("exercise recommendation", () => {
  const now = new Date("2026-11-14T12:00:00.000Z");
  const res = (exerciseId: string, daysAgo: number, source = "user") =>
    ({ exerciseId, source, completedAt: new Date(now.getTime() - daysAgo * 86_400_000).toISOString() }) as never;

  it("starts with untried core exercises, ignoring demo data", () => {
    expect(recommendExercise([], now)).toEqual({ exerciseId: "stroop", reason: "untried" });
    expect(recommendExercise([res("stroop", 1, "demo")], now)).toEqual({ exerciseId: "stroop", reason: "untried" });
    expect(recommendExercise([res("stroop", 1)], now).exerciseId).toBe("memory-grid");
  });

  it("then suggests the category practised longest ago", () => {
    const all = [res("stroop", 1), res("memory-grid", 6), res("go-no-go", 2), res("visual-search", 3), res("symbol-matching", 4)];
    expect(recommendExercise(all, now)).toEqual({ exerciseId: "n-back", reason: "stale", category: "memory", days: 6 });
  });
});
