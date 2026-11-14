import { type DiscreteLogic, type Trial, listSession } from "./engine";
import { accuracy, count, mean, median, sd, validRts } from "./metrics";
import { shuffle, substream } from "./rng";

/** SART (Robertson et al. 1997): respond to every digit except 3. */

export const NOGO_DIGIT = 3;
export const FONT_SCALES = [0.6, 0.8, 1, 1.2, 1.4];

export interface SartStimulus {
  digit: number;
  scale: number;
  digitMs: number;
}

export type SartParams = { trials: number; digitMs: number; maskMs: number };

export function sartTrials(n: number, digitMs: number, maskMs: number, rand: () => number): Trial<SartStimulus>[] {
  const out: Trial<SartStimulus>[] = [];
  while (out.length < n) {
    for (const digit of shuffle(rand, [1, 2, 3, 4, 5, 6, 7, 8, 9])) {
      if (out.length >= n) break;
      const nogo = digit === NOGO_DIGIT;
      const scale = FONT_SCALES[Math.floor(rand() * FONT_SCALES.length)];
      out.push({
        condition: nogo ? "nogo" : "go",
        stimulus: { digit, scale, digitMs },
        label: `digit=${digit}`,
        data: { digit, scale },
        responseMode: "detection",
        expected: nogo ? null : "go",
        stimulusMs: digitMs,
        windowMs: digitMs + maskMs,
        fixedSoa: true,
        itiMs: 0,
        block: 0,
      });
    }
  }
  return out;
}

export const sustainedAttention: DiscreteLogic<SartParams, SartStimulus> = {
  kind: "discrete",
  params(level) {
    if (level === "beginner") return { trials: 54, digitMs: 400, maskMs: 900 };
    if (level === "advanced") return { trials: 225, digitMs: 250, maskMs: 900 };
    return { trials: 108, digitMs: 300, maskMs: 900 };
  },
  session(p, seed) {
    return listSession(sartTrials(p.trials, p.digitMs, p.maskMs, substream(seed, 0)));
  },
  practice(p, seed) {
    return listSession(sartTrials(9, p.digitMs, p.maskMs, substream(seed, 99)));
  },
  score(records) {
    const go = records.filter((r) => r.condition === "go");
    const nogo = records.filter((r) => r.condition === "nogo");
    const goRts = validRts(go);
    const quarter = Math.ceil(records.length / 4);
    const q = [0, 1, 2, 3].map((i) => median(validRts(records.slice(i * quarter, (i + 1) * quarter))));
    const commissions = count(nogo, (r) => r.response !== null);
    // Speed of the four go responses before each no-go trial, split by outcome (Robertson 1997).
    const preRt = (failed: boolean) => {
      const values: number[] = [];
      records.forEach((r, i) => {
        if (r.condition !== "nogo" || (r.response !== null) !== failed) return;
        values.push(...validRts(records.slice(Math.max(0, i - 4), i)));
      });
      return median(values);
    };
    return {
      primaryMetric: "commissionRate",
      accuracy: accuracy(records),
      medianRtMs: median(goRts),
      metrics: {
        accuracy: accuracy(records),
        commissions,
        commissionRate: nogo.length ? commissions / nogo.length : 0,
        omissions: count(go, (r) => r.response === null),
        medianGoRt: median(goRts),
        rtCv: goRts.length > 2 ? Math.round((sd(goRts) / mean(goRts)) * 100) / 100 : 0,
        rtQ1: q[0],
        rtQ2: q[1],
        rtQ3: q[2],
        rtQ4: q[3],
        vigilanceChange: q[0] && q[3] ? q[3] - q[0] : 0,
        ...(commissions >= 2 && nogo.length - commissions >= 2 ? { preErrorRt: preRt(true), preCorrectRt: preRt(false) } : {}),
      },
    };
  },
};
