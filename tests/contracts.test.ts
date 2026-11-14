import { describe, expect, it } from "vitest";
import { LocalStorageRepository, STORAGE_KEY } from "@/data/adapters/local-storage";
import { migrateDataV2toV3, parseLabel } from "@/data/migrations";
import { validateExerciseResult } from "@/data/validate";
import { EXERCISE_META, TASK_VERSIONS, configKey, restoreOptions } from "@/domain/exercises";
import type { ExerciseResult, TrialRecord } from "@/domain/types";
import { recordTrial, trialAccuracy } from "@/lib/exercises/engine";
import { expectedResponse, recallRecord } from "@/lib/exercises/recall";
import { LOGIC } from "@/lib/exercises/registry";
import { isUuid, newId, uuidFromLegacyId } from "@/lib/utils";
import { MemoryStorage } from "./helpers/memory-storage";

/** Plays one session of any exercise with a simple deterministic participant. */
function play(id: (typeof EXERCISE_META)[number]["id"], level = "intermediate"): { records: TrialRecord[]; result: ExerciseResult } {
  const meta = EXERCISE_META.find((e) => e.id === id)!;
  const lvl = meta.levels.includes(level as never) ? level : meta.levels[0];
  const logic = LOGIC[id];
  const variant = meta.variants?.[0];
  const params = logic.params(lvl as never, variant, {});
  const records: TrialRecord[] = [];
  if (logic.kind === "recall") {
    for (let i = 0; i < 30; i++) {
      const t = logic.next(records, params as never, 5);
      if (!t) break;
      const exp = expectedResponse(t);
      records.push(recallRecord(t, i % 3 === 2 ? [...exp].reverse() : exp, 1000, "touch"));
    }
  } else {
    const s = logic.session(params, 5);
    for (let i = 0; i < 400; i++) {
      const t = s.next({ history: records, elapsedMs: i * 1000 });
      if (!t) break;
      const resp = i % 5 === 4 ? null : i % 7 === 3 ? "wrong" : t.expected;
      records.push(recordTrial(t, i, resp, resp ? 420 + (i % 9) * 15 : null, "keyboard"));
    }
  }
  const scored = logic.score(records, params as never);
  const now = new Date("2026-11-14T10:00:00.000Z");
  const result: ExerciseResult = {
    id: newId(),
    schemaVersion: 3,
    taskVersion: TASK_VERSIONS[id],
    source: "user",
    exerciseId: id,
    sessionId: newId(),
    ...(variant ? { variant } : {}),
    difficulty: { level: lvl as never, params, options: {} },
    configKey: configKey(id, lvl as never, variant, {}),
    seed: 5,
    startedAt: new Date(now.getTime() - 60_000).toISOString(),
    completedAt: now.toISOString(),
    durationMs: 60_000,
    interruptions: 0,
    trials: records,
    ...scored,
  };
  return { records, result };
}

describe("result contract v3", () => {
  for (const meta of EXERCISE_META) {
    it(`${meta.id}: valid, serialisable, consistent semantics`, () => {
      const { records, result } = play(meta.id);
      expect(validateExerciseResult(result, { requireUuid: true })).toEqual([]);
      // Round-trips through JSON without loss (what localStorage and an API both do).
      expect(JSON.parse(JSON.stringify(result))).toEqual(result);
      // One accuracy definition across all exercises.
      expect(result.accuracy).toBeCloseTo(trialAccuracy(records), 12);
      // Every trial has structured stimulus data.
      expect(records.every((r) => r.stimulusData && Object.keys(r.stimulusData).length > 0)).toBe(true);
      // Input source is recorded for responses.
      expect(records.some((r) => r.input)).toBe(true);
    });
  }

  it("n-back filler trials are recorded but not scored", () => {
    const { records } = play("n-back");
    const fillers = records.filter((r) => r.condition === "filler");
    expect(fillers.length).toBeGreaterThan(0);
    expect(fillers.every((r) => r.scored === false)).toBe(true);
  });

  it("the validator rejects common contract errors", () => {
    const { result } = play("flanker");
    expect(validateExerciseResult({ ...result, completedAt: "14.11.2026" })).toContain("completedAt is not an ISO-8601 UTC timestamp");
    expect(validateExerciseResult({ ...result, accuracy: 0.123 })).toContain("accuracy does not equal correct ÷ scored trials");
    expect(validateExerciseResult({ ...result, id: "e_abc" }, { requireUuid: true })).toContain("id is not a UUID");
    const badTrial = { ...result.trials[0], outcome: "hit" as const };
    expect(validateExerciseResult({ ...result, trials: [badTrial] }).some((x) => x.includes("outcome hit invalid for choice"))).toBe(true);
  });
});

describe("ids", () => {
  it("new ids are v4 UUIDs; legacy ids map to stable UUIDs", () => {
    expect(newId()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    const a = uuidFromLegacyId("e_mwgyw4hd5f0511d7");
    expect(isUuid(a)).toBe(true);
    expect(a).toBe(uuidFromLegacyId("e_mwgyw4hd5f0511d7"));
    expect(a).not.toBe(uuidFromLegacyId("e_mwgyw4hd5f0511d8"));
    expect(uuidFromLegacyId(a)).toBe(a);
  });
});

describe("migration to v3", () => {
  const v2Doc = {
    profile: { name: "Ana", goals: ["study"], onboardedAt: "2026-10-01T10:00:00.000Z" },
    preferences: { theme: "dark" },
    sessions: [{ id: "s_old1", source: "user", goal: "g", plannedMinutes: 25, startedAt: "2026-11-01T09:00:00.000Z", endedAt: "2026-11-01T09:25:00.000Z", focusedSeconds: 1500, status: "completed" }],
    distractions: [{ id: "d_old1", source: "user", kind: "interruption", sessionId: "s_old1", offsetSeconds: 60, at: "2026-11-01T09:01:00.000Z", trigger: "phone-urge" }],
    exerciseResults: [
      {
        id: "e_old1", schemaVersion: 2, source: "user", exerciseId: "memory-grid", sessionId: "p_run1", variant: "forward",
        difficulty: { level: "intermediate", params: { itemMs: 1000 } }, configKey: "memory-grid|forward|intermediate|speed=slow",
        seed: 1, startedAt: "2026-11-01T10:00:00.000Z", completedAt: "2026-11-01T10:03:00.000Z", durationMs: 180000, interruptions: 0,
        trials: [
          { index: 0, block: 0, condition: "length-3", stimulus: "1-5-7", expected: "1-5-7", response: "1-5-7", correct: true, rtMs: 2000, level: 3 },
          { index: 1, block: 0, condition: "length-3", stimulus: "2-4-8", expected: "2-4-8", response: "4-2-8", correct: false, rtMs: 2500, level: 3 },
        ],
        metrics: { span: 3, itemAccuracy: 0.6667 }, primaryMetric: "span", accuracy: 0.6667,
      },
      {
        id: "e_old2", schemaVersion: 2, source: "user", exerciseId: "go-no-go", sessionId: "x_1", variant: "shapes",
        difficulty: { level: "beginner", params: {} }, configKey: "go-no-go|shapes|beginner|-",
        seed: 2, startedAt: "2026-11-01T11:00:00.000Z", completedAt: "2026-11-01T11:02:00.000Z", durationMs: 120000, interruptions: 1,
        trials: [
          { index: 0, block: 0, condition: "go", stimulus: "shapes:go", expected: "go", response: "go", correct: true, rtMs: 350, outcome: "hit" },
          { index: 1, block: 0, condition: "nogo", stimulus: "shapes:nogo", expected: null, response: "go", correct: false, rtMs: 300, outcome: "false-alarm" },
        ],
        metrics: { commissionRate: 1 }, primaryMetric: "commissionRate", accuracy: 0.5,
      },
      {
        id: "e_old3", schemaVersion: 2, source: "user", exerciseId: "flanker", sessionId: "x_2",
        difficulty: { level: "beginner", params: {} }, configKey: "flanker|default|beginner|-",
        seed: 3, startedAt: "2026-11-01T12:00:00.000Z", completedAt: "2026-11-01T12:01:00.000Z", durationMs: 60000, interruptions: 0,
        trials: [
          { index: 0, block: 0, condition: "congruent", stimulus: "congruent;target=right;spacing=1", expected: "right", response: "right", correct: true, rtMs: 400, outcome: "hit" },
          { index: 1, block: 0, condition: "incongruent", stimulus: "incongruent;target=left;spacing=1", expected: "left", response: null, correct: false, rtMs: null, outcome: "miss" },
        ],
        metrics: { interference: 0 }, primaryMetric: "interference", accuracy: 0.5,
      },
    ],
    programRuns: [{ id: "p_run1", programId: "memory-control", startedAt: "2026-11-01T10:00:00.000Z", steps: [{ kind: "exercise", exerciseId: "memory-grid", level: "intermediate" }, { kind: "focus", minutes: 25 }], completed: ["e_old1", "s_old1"] }],
  };

  it("converts ids to stable UUIDs and keeps every reference intact", () => {
    const d = migrateDataV2toV3(v2Doc as never);
    const sessionId = d.sessions[0].id;
    expect(isUuid(sessionId)).toBe(true);
    expect(d.distractions[0].sessionId).toBe(sessionId);
    expect(d.programRuns[0].completed).toEqual([d.exerciseResults[0].id, sessionId]);
    expect(d.exerciseResults[0].sessionId).toBe(d.programRuns[0].id);
    // Idempotent.
    expect(migrateDataV2toV3(d as never)).toEqual(d);
  });

  it("normalises outcomes, options, accuracy and structured stimuli without touching metrics", () => {
    const [grid, gng, flanker] = migrateDataV2toV3(v2Doc as never).exerciseResults;
    expect(grid.difficulty.options).toEqual({ speed: "slow" });
    expect(grid.accuracy).toBe(0.5); // trial-level now; item-level kept in metrics
    expect(grid.metrics).toEqual({ span: 3, itemAccuracy: 0.6667 });
    expect(grid.trials[0].stimulusData).toEqual({ items: [1, 5, 7] });
    expect(gng.trials.map((t) => t.outcome)).toEqual(["hit", "false-alarm"]);
    expect(flanker.trials.map((t) => t.outcome)).toEqual(["correct", "timeout"]);
    expect(flanker.trials[0].stimulusData).toEqual({ tag: "congruent", target: "right", spacing: 1 });
    for (const r of [grid, gng, flanker]) expect(validateExerciseResult(r, { requireUuid: true })).toEqual([]);
  });

  it("reads v2 storage, writes v3, and keeps the v2 key as a backup", async () => {
    const storage = new MemoryStorage();
    storage.setItem("neurofocus:data:v2", JSON.stringify(v2Doc));
    const repo = new LocalStorageRepository({ storage: () => storage, events: () => undefined });
    const data = await repo.load();
    expect(data.exerciseResults).toHaveLength(3);
    expect(data.profile.name).toBe("Ana");
    expect(JSON.parse(storage.getItem(STORAGE_KEY)!).exerciseResults[0].schemaVersion).toBe(3);
    expect(storage.getItem("neurofocus:data:v2")).toBe(JSON.stringify(v2Doc));
  });

  it("migrates v1 through v2 to v3 and keeps the v1 key", async () => {
    const storage = new MemoryStorage();
    const v1 = { profile: { name: "B" }, preferences: {}, sessions: [], distractions: [], exerciseResults: [{ id: "e1", source: "user", exerciseId: "stroop", completedAt: "2026-10-02T10:00:00.000Z", score: 92, accuracy: 0.92, details: { congruentRt: 600, incongruentRt: 700 } }] };
    storage.setItem("neurofocus:data:v1", JSON.stringify(v1));
    const data = await new LocalStorageRepository({ storage: () => storage, events: () => undefined }).load();
    expect(data.exerciseResults[0]).toMatchObject({ schemaVersion: 3, configKey: "stroop|legacy|v1|-", accuracy: 0.92, metrics: { rtIncongruent: 700 } });
    expect(storage.getItem("neurofocus:data:v1")).not.toBeNull();
  });

  it("does not migrate over unreadable legacy data", async () => {
    const storage = new MemoryStorage();
    storage.setItem("neurofocus:data:v2", "{broken");
    await expect(new LocalStorageRepository({ storage: () => storage, events: () => undefined }).load()).rejects.toMatchObject({ code: "corrupt", key: "neurofocus:data:v2" });
    expect(storage.getItem(STORAGE_KEY)).toBeNull();
    expect(storage.getItem("neurofocus:data:v2")).toBe("{broken");
  });

  it("parses legacy labels", () => {
    expect(parseLabel("word=red;ink=blue", "choice")).toEqual({ word: "red", ink: "blue" });
    expect(parseLabel("color=0;shape=2;count=1;rule=color;prev=-", "choice")).toEqual({ color: 0, shape: 2, count: 1, rule: "color", prev: null });
  });
});

describe("restoring options from history", () => {
  it("restores the Memory Grid speed and other options", () => {
    expect(restoreOptions({ difficulty: { options: { speed: "fast" } }, configKey: "memory-grid|forward|intermediate|speed=fast" })).toEqual({ speed: "fast" });
    // v2 results without stored options fall back to the config key.
    expect(restoreOptions({ difficulty: {}, configKey: "memory-grid|forward|intermediate|speed=slow" })).toEqual({ speed: "slow" });
    expect(restoreOptions({ difficulty: {}, configKey: "stroop|default|advanced|timed=true" })).toEqual({ timed: true });
    expect(restoreOptions({ difficulty: { options: { tones: "pattern" } }, configKey: "x|default|beginner|tones=pattern" })).toEqual({});
  });
});
