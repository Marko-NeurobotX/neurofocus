/** Seeded randomness so every session can be reproduced from its seed. */

export type Rand = () => number;

export function mulberry32(seed: number): Rand {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Independent stream for a sub-part of a session (block, trial…), stable across re-calls. */
export function substream(seed: number, ...parts: number[]): Rand {
  let h = seed >>> 0;
  for (const p of parts) h = Math.imul(h ^ (p + 0x9e3779b9), 0x85ebca6b) >>> 0;
  return mulberry32(h);
}

export function newSeed() {
  return Math.floor(Math.random() * 2 ** 31);
}

export function int(rand: Rand, min: number, max: number) {
  return min + Math.floor(rand() * (max - min + 1));
}

export function pick<T>(rand: Rand, list: readonly T[]): T {
  return list[Math.floor(rand() * list.length)];
}

export function shuffle<T>(rand: Rand, list: readonly T[]): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Shuffle, then repair immediate repeats where possible (no identical neighbours by `key`). */
export function shuffleNoRepeat<T>(rand: Rand, list: readonly T[], key: (x: T) => string): T[] {
  const out = shuffle(rand, list);
  for (let i = 1; i < out.length; i++) {
    if (key(out[i]) !== key(out[i - 1])) continue;
    const j = out.findIndex((x, k) => k > i && key(x) !== key(out[i - 1]) && (k + 1 >= out.length || key(out[k + 1]) !== key(out[i])));
    if (j > -1) [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
