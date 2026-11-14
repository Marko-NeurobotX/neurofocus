import { describe, expect, it } from "vitest";
import { EXERCISE_META } from "@/domain/exercises";
import type { TrialRecord } from "@/domain/types";
import { type Trial, recordTrial } from "@/lib/exercises/engine";
import type { RecallLogic } from "@/lib/exercises/recall";
import { expectedResponse, recallRecord } from "@/lib/exercises/recall";
import { type AnyDiscrete, LOGIC } from "@/lib/exercises/registry";
import { mulberry32 } from "@/lib/exercises/rng";

/**
 * Golden snapshots of scoring output. They pin current behaviour so that
 * contract changes (schema, ids, outcomes) cannot silently change scores.
 * Any intended scoring change must update these snapshots deliberately.
 */

const SEEDS = [11, 2026];

/** Deterministic simulated participant: mostly correct, RT varies with condition, some errors and misses. */
function participant(seed: number) {
  const rand = mulberry32(seed * 7 + 1);
  return (t: Trial): { response: string | null; rt: number | null } => {
    const r = rand();
    const base = 380 + Math.round(rand() * 260) + (t.condition.includes("incongruent") || t.condition === "switch" ? 90 : 0);
    if (t.expected === null) return r < 0.2 ? { response: "go", rt: base - 60 } : { response: null, rt: null };
    if (r < 0.07) return { response: null, rt: null };
    if (r < 0.15) return { response: "wrong", rt: base };
    return { response: t.expected, rt: base };
  };
}

function runDiscrete(logic: AnyDiscrete, level: string, variant: string | undefined, seed: number) {
  const p = logic.params(level as never, variant, {});
  const s = logic.session(p, seed);
  const answer = participant(seed);
  const history: TrialRecord[] = [];
  let elapsed = 0;
  for (let i = 0; i < 2000; i++) {
    const t = s.next({ history, elapsedMs: elapsed });
    if (!t) break;
    const { response, rt } = answer(t);
    history.push(recordTrial(t, history.length, response, rt));
    elapsed += 1100;
  }
  return { params: p, history, scored: logic.score(history, p) };
}

function runRecall(logic: RecallLogic, level: string, variant: string | undefined, seed: number) {
  const p = logic.params(level as never, variant, {});
  const rand = mulberry32(seed);
  const history: TrialRecord[] = [];
  for (let i = 0; i < 40; i++) {
    const t = logic.next(history, p, seed);
    if (!t) break;
    const exp = expectedResponse(t);
    const ok = rand() > (t.length - 2) * 0.12;
    const resp = ok ? exp : t.length > 2 ? [...exp.slice(0, -2), exp.at(-1)!, exp.at(-2)!] : [exp[0], (exp[0] + 1) % p.pool];
    history.push(recallRecord(t, resp, 900 * t.length));
  }
  return { params: p, history, scored: logic.score(history, p) };
}

describe("golden scoring", () => {
  for (const meta of EXERCISE_META) {
    for (const level of meta.levels) {
      for (const variant of meta.variants ?? [undefined]) {
        for (const seed of SEEDS) {
          it(`${meta.id} ${level} ${variant ?? "-"} seed ${seed}`, () => {
            const logic = LOGIC[meta.id];
            const out = logic.kind === "recall" ? runRecall(logic, level, variant, seed) : runDiscrete(logic, level, variant, seed);
            expect({
              trials: out.history.length,
              labels: out.history.slice(0, 6).map((r) => r.stimulus),
              correct: out.history.filter((r) => r.correct).length,
              scored: out.scored,
            }).toMatchSnapshot();
          });
        }
      }
    }
  }
});
