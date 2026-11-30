export interface SeededRng {
  next(): number;
  range(min: number, max: number): number;
  gaussian(): number;
}

export function createSeededRng(seed: number): SeededRng {
  let state = seed >>> 0;
  const next = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    range(min: number, max: number): number {
      return min + (max - min) * next();
    },
    gaussian(): number {
      const u1 = Math.max(1e-7, next());
      const u2 = next();
      return Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
    },
  };
}
