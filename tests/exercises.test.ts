import { describe, expect, it } from "vitest";
import type { TrialRecord } from "@/domain/types";
import { configKey } from "@/domain/exercises";
import { type Trial, type TrialSession, recordTrial } from "@/lib/exercises/engine";
import { adaptiveGoProbability, goNoGo } from "@/lib/exercises/go-no-go";
import { flanker, adaptiveSpacingStep } from "@/lib/exercises/flanker";
import { median, slope } from "@/lib/exercises/metrics";
import { adaptivePosition, nBack, nbackBlock } from "@/lib/exercises/n-back";
import { patternRecognition, prItem } from "@/lib/exercises/pattern-recognition";
import { memoryGrid, nextLength, recallRecord, sequenceRecall, expectedResponse } from "@/lib/exercises/recall";
import { mulberry32 } from "@/lib/exercises/rng";
import { ruleShift, rsCard } from "@/lib/exercises/rule-shift";
import { stroop, stroopBlock, adaptiveColors } from "@/lib/exercises/stroop";
import { sustainedAttention } from "@/lib/exercises/sustained-attention";
import { symbolMatching } from "@/lib/exercises/symbol-matching";
import { correctKey, taskSwitching } from "@/lib/exercises/task-switching";
import { visualSearch } from "@/lib/exercises/visual-search";

type Policy = (t: Trial, i: number) => { response: string | null; rt: number | null };

/** Runs a session to the end with a simulated participant. */
function simulate(session: TrialSession, policy: Policy, msPerTrial = 800) {
  const history: TrialRecord[] = [];
  let elapsed = 0;
  for (let guard = 0; guard < 2000; guard++) {
    const t = session.next({ history, elapsedMs: elapsed });
    if (!t) break;
    // Purity: asking again yields the same trial.
    expect(session.next({ history, elapsedMs: elapsed })?.label).toBe(t.label);
    const { response, rt } = policy(t, history.length);
    history.push(recordTrial(t, history.length, response, rt));
    elapsed += msPerTrial;
  }
  return history;
}

const perfect: Policy = (t) => ({ response: t.expected, rt: 500 });

describe("stroop", () => {
  it("balances conditions and keeps incongruent words different from inks", () => {
    const trials = stroopBlock(4, 36, mulberry32(1), 0, 0);
    const counts = Object.fromEntries(["congruent", "incongruent", "neutral"].map((c) => [c, trials.filter((t) => t.condition === c).length]));
    expect(counts).toEqual({ congruent: 12, incongruent: 12, neutral: 12 });
    for (const t of trials) {
      const s = t.stimulus;
      if (t.condition === "incongruent") expect(s.word).not.toBe(s.ink);
      if (t.condition === "congruent") expect(s.word).toBe(s.ink);
      if (t.condition === "neutral") expect(s.word).toBeNull();
      expect(t.expected).toBe(s.ink);
    }
    expect(new Set(trials.map((t) => t.stimulus.ink)).size).toBe(4);
  });

  it("is reproducible from its seed", () => {
    const p = stroop.params("advanced", undefined, {});
    const a = simulate(stroop.session(p, 42), perfect).map((r) => r.stimulus);
    const b = simulate(stroop.session(p, 42), perfect).map((r) => r.stimulus);
    expect(a).toEqual(b);
    expect(a).toHaveLength(48);
  });

  it("computes interference against the neutral baseline", () => {
    const p = stroop.params("intermediate", undefined, {});
    const rts = { congruent: 520, neutral: 560, incongruent: 650 } as Record<string, number>;
    const recs = simulate(stroop.session(p, 3), (t) => ({ response: t.expected, rt: rts[t.condition] }));
    const s = stroop.score(recs, p);
    expect(s.metrics.interference).toBe(90);
    expect(s.metrics.facilitation).toBe(40);
    expect(s.accuracy).toBe(1);
  });

  it("adapts colour count by block accuracy", () => {
    const p = stroop.params("adaptive", undefined, {});
    const recs = simulate(stroop.session(p, 5), perfect);
    expect(recs.map((r) => r.level)).toEqual([...Array(12).fill(4), ...Array(12).fill(6), ...Array(12).fill(6), ...Array(12).fill(6)]);
    const wrong = simulate(stroop.session(p, 5), () => ({ response: "none", rt: 600 }));
    expect(adaptiveColors(wrong.slice(0, 12), 4)).toBe(3);
  });

  it("counts timeouts as errors in the timed challenge", () => {
    const p = stroop.params("beginner", undefined, { timed: true });
    expect(p.deadlineMs).toBe(2000);
    const recs = simulate(stroop.session(p, 9), (t, i) => (i % 4 === 0 ? { response: null, rt: null } : perfect(t, i)));
    expect(stroop.score(recs, p).metrics.timeouts).toBe(6);
  });
});

describe("visual search", () => {
  it("builds feature and conjunction displays with the right distractors", () => {
    const p = visualSearch.params("intermediate", undefined, {});
    const recs: Trial[] = [];
    const s = visualSearch.session(p, 11);
    simulate(s, (t) => {
      recs.push(t);
      return perfect(t, 0);
    });
    expect(recs).toHaveLength(48);
    for (const t of recs) {
      const st = t.stimulus as { items: { shape: string; tone: number; target?: boolean }[]; present: boolean; setSize: number };
      expect(st.items).toHaveLength(st.setSize);
      expect(st.items.some((i) => i.target)).toBe(st.present);
      const distractors = st.items.filter((i) => !i.target);
      if (t.condition === "feature") expect(distractors.every((d) => d.tone === 1 && d.shape === "circle")).toBe(true);
      else expect(distractors.every((d) => (d.shape === "square") !== (d.tone === 1))).toBe(true);
    }
    expect(recs.filter((t) => t.expected === "present")).toHaveLength(24);
  });

  it("estimates a search slope", () => {
    const p = visualSearch.params("advanced", undefined, {});
    const recs = simulate(visualSearch.session(p, 2), (t) => {
      const n = Number(/n=(\d+)/.exec(t.label)![1]);
      return { response: t.expected, rt: 400 + 25 * n };
    });
    expect(visualSearch.score(recs, p).metrics.slopeConjunction).toBe(25);
  });
});

describe("sustained attention", () => {
  it("uses cycles of 1–9 with an 11 % no-go rate and the original timing at advanced", () => {
    const p = sustainedAttention.params("advanced", undefined, {});
    expect(p).toEqual({ trials: 225, digitMs: 250, maskMs: 900 });
    const recs = simulate(sustainedAttention.session(p, 4), perfect);
    expect(recs.filter((r) => r.condition === "nogo")).toHaveLength(25);
  });

  it("scores commissions, omissions and vigilance change", () => {
    const p = sustainedAttention.params("beginner", undefined, {});
    const recs = simulate(sustainedAttention.session(p, 4), (t, i) =>
      t.expected === null ? { response: i < 27 ? "go" : null, rt: 300 } : { response: "go", rt: i < 27 ? 350 : 450 },
    );
    const s = sustainedAttention.score(recs, p);
    expect(s.metrics.commissions).toBeGreaterThan(0);
    expect(s.metrics.omissions).toBe(0);
    expect(s.metrics.vigilanceChange).toBe(100);
  });
});

describe("go/no-go", () => {
  it("keeps the configured go probability and never opens with no-go", () => {
    for (const level of ["beginner", "intermediate", "advanced"] as const) {
      const p = goNoGo.params(level, "shapes", {});
      const recs = simulate(goNoGo.session(p, 7), perfect);
      expect(recs[0].condition).toBe("go");
      expect(recs.filter((r) => r.condition === "go").length / recs.length).toBeCloseTo(p.goProbability as number, 1);
    }
  });

  it("raises go probability after clean blocks and lowers it after many commissions", () => {
    const p = goNoGo.params("adaptive", "letters", {});
    const clean = simulate(goNoGo.session(p, 1), perfect);
    expect(adaptiveGoProbability(clean.slice(0, 40), 0.7)).toBe(0.8);
    const impulsive = simulate(goNoGo.session(p, 1), () => ({ response: "go", rt: 300 }));
    expect(adaptiveGoProbability(impulsive.slice(0, 40), 0.7)).toBe(0.6);
    expect(goNoGo.score(impulsive, p).metrics.commissionRate).toBe(1);
  });
});

describe("flanker", () => {
  it("balances conditions and computes interference", () => {
    const p = flanker.params("intermediate", undefined, {});
    const rts = { congruent: 450, neutral: 470, incongruent: 520 } as Record<string, number>;
    const recs = simulate(flanker.session(p, 8), (t) => ({ response: t.expected, rt: rts[t.condition] }));
    expect(recs.filter((r) => r.condition === "incongruent")).toHaveLength(15);
    expect(flanker.score(recs, p).metrics.interference).toBe(70);
  });

  it("moves flankers closer after accurate blocks", () => {
    const p = flanker.params("adaptive", undefined, {});
    const recs = simulate(flanker.session(p, 8), perfect);
    expect(adaptiveSpacingStep(recs)).toBe(4);
  });
});

describe("task switching", () => {
  it("maps keys per task and alternates in AABB runs at beginner", () => {
    expect(correctKey("parity", 3)).toBe("left");
    expect(correctKey("magnitude", 3)).toBe("left");
    expect(correctKey("magnitude", 8)).toBe("right");
    const p = taskSwitching.params("beginner", undefined, {});
    const recs = simulate(taskSwitching.session(p, 6), perfect);
    expect(recs.slice(0, 5).map((r) => r.condition)).toEqual(["first", "repeat", "switch", "repeat", "switch"]);
  });

  it("computes switch cost excluding first and post-error trials", () => {
    const p = taskSwitching.params("intermediate", undefined, {});
    const recs = simulate(taskSwitching.session(p, 6), (t) => ({ response: t.expected, rt: t.condition === "switch" ? 780 : 640 }));
    expect(taskSwitching.score(recs, p).metrics.switchCost).toBe(140);
  });
});

describe("n-back", () => {
  it("places exactly 6 targets per block and no accidental matches", () => {
    for (const n of [1, 2, 3]) {
      const block = nbackBlock(n, "position", 2500, mulberry32(n), 0);
      expect(block).toHaveLength(20 + n);
      expect(block.filter((t) => t.expected === "match")).toHaveLength(6);
      block.forEach((t, i) => {
        if (i < n) return;
        const isMatch = t.stimulus.item === block[i - n].stimulus.item;
        expect(isMatch).toBe(t.expected === "match");
      });
    }
  });

  it("separates hits, misses, false alarms and correct rejections", () => {
    const p = nBack.params("intermediate", "symbol", {});
    const recs = simulate(nBack.session(p, 3), (t, i) => {
      if (t.expected === "match") return i % 2 ? { response: "match", rt: 600 } : { response: null, rt: null };
      return i % 7 === 0 ? { response: "match", rt: 500 } : { response: null, rt: null };
    });
    const m = nBack.score(recs, p).metrics;
    expect(m.hits + m.misses).toBe(12);
    expect(m.hits + m.misses + m.falseAlarms + m.correctRejections).toBe(40);
    expect(m.falseAlarms).toBeGreaterThan(0);
  });

  it("raises n after a block with ≤ 2 errors", () => {
    const p = nBack.params("adaptive", "position", {});
    const recs = simulate(nBack.session(p, 2), perfect);
    expect([...new Set(recs.map((r) => r.level))]).toEqual([1, 2, 3, 4]);
    expect(adaptivePosition(recs.slice(0, 21), 1)).toEqual({ block: 1, offset: 0, n: 2 });
    expect(nBack.score(recs, p).metrics.meanN).toBe(2.5);
  });
});

describe("symbol matching", () => {
  it("stops at the time limit and scores correct per minute", () => {
    const p = symbolMatching.params("advanced", undefined, {});
    const recs = simulate(symbolMatching.session(p, 1), perfect, 1500);
    expect(recs).toHaveLength(40);
    expect(symbolMatching.score(recs, p).metrics.correctPerMinute).toBe(40);
  });

  it("never produces colour differences when shapes-only is on", () => {
    const p = symbolMatching.params("advanced", undefined, { shapeOnly: true });
    const recs = simulate(symbolMatching.session(p, 1), perfect, 300);
    expect(recs.some((r) => r.condition === "diff-tone")).toBe(false);
    expect(recs.filter((r) => r.condition === "same").length).toBeGreaterThan(50);
  });
});

describe("rule shift", () => {
  it("creates unambiguous cards", () => {
    for (let i = 0; i < 50; i++) {
      const c = rsCard(mulberry32(i));
      expect(new Set([c.color, c.shape, c.count]).size).toBe(3);
    }
  });

  it("shifts the rule after the criterion and counts perseverative errors", () => {
    const p = ruleShift.params("intermediate", undefined, {});
    // Participant keeps sorting by colour forever.
    const recs = simulate(ruleShift.session(p, 4), (t) => {
      const colour = /color=(\d)/.exec(t.label)![1];
      return { response: colour, rt: 900 };
    });
    const m = ruleShift.score(recs, p).metrics;
    expect(m.categories).toBe(1);
    expect(m.perseverativeErrors).toBe(recs.length - 8);
    const good = simulate(ruleShift.session(p, 4), perfect);
    expect(ruleShift.score(good, p).metrics.categories).toBe(5);
    expect(good).toHaveLength(40);
  });
});

describe("pattern recognition", () => {
  it("generates a unique correct answer among distinct options", () => {
    for (let i = 0; i < 40; i++) {
      const item = prItem(1 + (i % 3), 6, mulberry32(i));
      expect(item.options).toHaveLength(6);
      const keys = item.options.map((o) => `${o.shape}${o.count}${o.tone}`);
      expect(new Set(keys).size).toBe(6);
      expect(item.answerIndex).toBeGreaterThanOrEqual(0);
    }
  });

  it("adds a rule after two correct items and drops one after an error", () => {
    const p = patternRecognition.params("adaptive", undefined, {});
    const recs = simulate(patternRecognition.session(p, 1), (t, i) => (i === 6 ? { response: "x", rt: 4000 } : perfect(t, i)));
    expect(recs.map((r) => r.level)).toEqual([1, 1, 2, 2, 3, 3, 3, 2, 2, 3, 3, 3]);
  });
});

describe("recall tasks", () => {
  it("follows the Kessels procedure: stop when both trials of a length fail", () => {
    const p = memoryGrid.params("intermediate", "forward", {});
    const history: TrialRecord[] = [];
    const seq: number[] = [];
    for (let i = 0; i < 30; i++) {
      const t = memoryGrid.next(history, p, 5);
      if (!t) break;
      seq.push(t.length);
      const ok = t.length <= 5;
      history.push(recallRecord(t, ok ? expectedResponse(t) : [], 3000));
    }
    expect(seq).toEqual([3, 3, 4, 4, 5, 5, 6, 6]);
    const s = memoryGrid.score(history, p);
    expect(s.metrics.span).toBe(5);
    expect(s.metrics.totalScore).toBe(30);
  });

  it("scores reverse order and pattern variants correctly", () => {
    const rev = memoryGrid.params("beginner", "reverse", {});
    const t = memoryGrid.next([], rev, 1)!;
    expect(recallRecord(t, [...t.items].reverse(), 1000).correct).toBe(true);
    expect(recallRecord(t, t.items, 1000).correct).toBe(t.items.length === 1);
    const pat = memoryGrid.params("beginner", "pattern", {});
    const tp = memoryGrid.next([], pat, 1)!;
    expect(recallRecord(tp, [...tp.items].reverse(), 1000).correct).toBe(true);
  });

  it("applies the presentation-speed option", () => {
    expect(memoryGrid.params("intermediate", "forward", { speed: "slow" }).itemMs).toBe(1000);
    expect(memoryGrid.params("intermediate", "forward", { speed: "fast" }).itemMs).toBe(600);
  });

  it("runs a 1-up/1-down staircase and separates order from item errors", () => {
    const p = sequenceRecall.params("adaptive", undefined, {});
    const history: TrialRecord[] = [];
    for (let i = 0; i < 20; i++) {
      const t = sequenceRecall.next(history, p, 3);
      if (!t) break;
      const exp = expectedResponse(t);
      const resp = t.length >= 6 ? [...exp.slice(0, -2), exp.at(-1)!, exp.at(-2)!] : exp;
      history.push(recallRecord(t, resp, 2000));
    }
    expect(history).toHaveLength(14);
    expect(history.map((r) => r.level)).toEqual([4, 5, 6, 5, 6, 5, 6, 5, 6, 5, 6, 5, 6, 5]);
    const s = sequenceRecall.score(history, p);
    expect(s.metrics.threshold).toBe(5.5);
    expect(s.metrics.orderErrors).toBeGreaterThan(0);
    expect(s.metrics.itemErrors).toBe(0);
    expect(nextLength(history, p)).toBeNull();
  });
});

describe("shared utilities", () => {
  it("medians and slopes", () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([1, 2, 3, 10])).toBe(3);
    expect(slope([1, 2, 3], [10, 20, 30])).toBe(10);
  });

  it("flags anticipations and excludes them from RT", () => {
    const t = { condition: "x", stimulus: null, label: "x", data: {}, expected: "a", stimulusMs: null, windowMs: null, itiMs: 0, block: 0 };
    expect(recordTrial(t, 0, "a", 90).anticipation).toBe(true);
    const go = { ...t, responseMode: "detection" as const };
    expect(recordTrial({ ...go, expected: null }, 0, "a", 300).outcome).toBe("false-alarm");
    expect(recordTrial({ ...go, expected: null }, 0, null, null).outcome).toBe("correct-rejection");
    expect(recordTrial(go, 0, "a", 300).outcome).toBe("hit");
    expect(recordTrial(go, 0, null, null).outcome).toBe("miss");
    expect(recordTrial(t, 0, "a", 300).outcome).toBe("correct");
    expect(recordTrial(t, 0, "b", 300).outcome).toBe("incorrect");
    expect(recordTrial(t, 0, null, null).outcome).toBe("timeout");
  });

  it("builds config keys that separate options", () => {
    expect(configKey("stroop", "advanced", undefined, { timed: true })).toBe("stroop|default|advanced|timed=true");
    expect(configKey("stroop", "advanced", undefined, { timed: false })).toBe("stroop|default|advanced|-");
    expect(configKey("memory-grid", "beginner", "reverse", { speed: "standard" })).toBe("memory-grid|reverse|beginner|-");
  });
});
