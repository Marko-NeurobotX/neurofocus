import { readFileSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { EXERCISE_META, type ExerciseOptions, TASK_VERSIONS, configKey } from "@/domain/exercises";
import { LOGIC } from "@/lib/exercises/registry";
import type { ExerciseId, ExerciseResult } from "@/domain/types";
import { migrateResultV2toV3 } from "@/data/migrations";
import { LEVELS, RECALL_SPECS, SEEDS, SPECS, run, runRecall } from "./helpers/simulate";

/**
 * Exports complete results (trials + the frontend's own scoring) as golden
 * fixtures for the Django backend, which re-scores them and must agree exactly.
 * One file per exercise: <dir>/<exerciseId>_golden.json.
 *
 * Skipped unless EXPORT_GOLDEN is set to the output directory:
 *   EXPORT_GOLDEN=../neurofocus-backend/tests/fixtures npx vitest run tests/export-golden-fixtures.test.ts
 */

const OUT = process.env.EXPORT_GOLDEN;

describe.skipIf(!OUT)("export golden fixtures for the span tasks", () => {
  for (const spec of RECALL_SPECS) {
    it(`writes ${spec.id} results`, () => {
      const variants = spec.variants ?? [undefined];
      const results = [
        ...variants.flatMap((variant) => LEVELS.flatMap((level) => SEEDS.map((seed) => runRecall(spec, level, spec.optionSets[0], seed, "typical", variant)))),
        // Other option sets: at every level for the first variant.
        ...spec.optionSets.slice(1).flatMap((options) => LEVELS.flatMap((level) => SEEDS.map((seed) => runRecall(spec, level, options, seed, "typical", variants[0])))),
        ...spec.extraRuns.flatMap(({ level, profile }) => SEEDS.map((seed) => runRecall(spec, level, spec.optionSets[0], seed, profile, variants[0]))),
      ];
      expect(new Set(results.map((r) => r.id)).size).toBe(results.length);
      writeFileSync(
        `${OUT}/${spec.id}_golden.json`,
        JSON.stringify({ generatedBy: "tests/export-golden-fixtures.test.ts", exercise: spec.id, results }, null, 1) + "\n",
      );
    });
  }
});

describe.skipIf(!OUT)("export golden fixtures for the backend", () => {
  for (const spec of SPECS) {
    it(`writes ${spec.id} results`, () => {
      const variants = spec.variants ?? [undefined];
      const levels = spec.levels ?? LEVELS;
      const extra = spec.extraRuns ?? [];
      const results = [
        ...variants.flatMap((variant) =>
          levels.flatMap((level) => spec.optionSets.flatMap((options) => SEEDS.map((seed) => run(spec, level, options, seed, "typical", variant)))),
        ),
        ...(spec.adaptiveProfiles ?? []).flatMap((profile) => SEEDS.map((seed) => run(spec, "adaptive", {}, seed, profile, variants[0]))),
        ...extra.flatMap(({ level, profile }) => SEEDS.map((seed) => run(spec, level, {}, seed, profile, variants[0]))),
      ];
      expect(results.length).toBe(
        variants.length * levels.length * spec.optionSets.length * SEEDS.length + ((spec.adaptiveProfiles?.length ?? 0) + extra.length) * SEEDS.length,
      );
      writeFileSync(
        `${OUT}/${spec.id}_golden.json`,
        JSON.stringify({ generatedBy: "tests/export-golden-fixtures.test.ts", exercise: spec.id, results }, null, 1) + "\n",
      );
    });
  }
});

/**
 * Results recorded before schema 3 (phase 2) and migrated on this device, as "Prenesi na nalog" uploads them:
 * one golden result per configuration, stripped to the v2 shape, then migrated by the app's own code.
 * Written to <dir>/<exerciseId>_from_v2.json; the backend must verify them like new results.
 */
const FROM_V2: ExerciseId[] = ["memory-grid", "sequence-recall", "symbol-matching", "rule-shift", "pattern-recognition"];

/** Copy without the given keys (key order kept). */
const drop = (o: object, keys: string[]) => Object.fromEntries(Object.entries(o).filter(([k]) => !keys.includes(k)));

function asMigratedFromV2(r: ExerciseResult): ExerciseResult {
  const v2 = {
    ...drop(r, ["taskVersion", "context"]),
    schemaVersion: 2 as const,
    difficulty: { level: r.difficulty.level, params: r.difficulty.params },
    trials: r.trials.map((t) => drop(t, ["responseMode", "scored", "outcome", "stimulusData"])),
  };
  return migrateResultV2toV3(v2 as never, (id) => id);
}

describe.skipIf(!OUT)("export results migrated from schema 2", () => {
  for (const id of FROM_V2) {
    it(`writes ${id} results as migrated from v2`, () => {
      const golden = JSON.parse(readFileSync(`${OUT}/${id}_golden.json`, "utf8")).results as ExerciseResult[];
      const one = [...new Map(golden.map((r) => [r.configKey, r])).values()];
      const results = one.map(asMigratedFromV2);
      expect(results.every((r) => r.schemaVersion === 3 && r.taskVersion === 1)).toBe(true);
      writeFileSync(`${OUT}/${id}_from_v2.json`, JSON.stringify({ generatedBy: "tests/export-golden-fixtures.test.ts", exercise: id, results }, null, 1) + "\n");
    });
  }
});

/**
 * Every configuration the training screen can submit: level × variant × each option value,
 * plus tones = "pattern" for exercises that draw tones (the "uzorci umjesto boja" preference).
 * Options are recorded as the screen records them: defaults included. The backend must accept all.
 */
describe.skipIf(!OUT)("export every submittable configuration", () => {
  it("writes configurations.json", () => {
    const rows = EXERCISE_META.flatMap((meta) => {
      let optionSets: ExerciseOptions[] = [Object.fromEntries((meta.options ?? []).map((o) => [o.id, o.default]))];
      for (const o of meta.options ?? []) {
        const values = o.kind === "toggle" ? [false, true] : (o.choices ?? []);
        optionSets = optionSets.flatMap((set) => values.map((v) => ({ ...set, [o.id]: v })));
      }
      if (meta.usesTones) optionSets = optionSets.flatMap((set) => [set, { ...set, tones: "pattern" as const }]);
      const variants = meta.variants ?? [undefined];
      return meta.levels.flatMap((level) =>
        variants.flatMap((variant) =>
          optionSets.map((options) => ({
            exerciseId: meta.id,
            taskVersion: TASK_VERSIONS[meta.id],
            level,
            ...(variant ? { variant } : {}),
            params: LOGIC[meta.id].params(level, variant, options),
            options,
            configKey: configKey(meta.id, level, variant, options),
          })),
        ),
      );
    });
    expect(new Set(rows.map((r) => r.exerciseId)).size).toBe(12);
    writeFileSync(`${OUT}/configurations.json`, JSON.stringify({ generatedBy: "tests/export-golden-fixtures.test.ts", configurations: rows }, null, 1) + "\n");
  });
});
