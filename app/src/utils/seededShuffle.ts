/** Fallback when no daily seed is provided — keeps SSR/client order identical. */
export const DEFAULT_SHUFFLE_SEED = "1970-01-01";

/** FNV-1a 32-bit hash of a string (stable across JS runtimes). */
export function hashStringFnv1a(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** Mulberry32 PRNG — fast, deterministic, good enough for UI shuffle. */
export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Pure Fisher–Yates shuffle seeded by a string (e.g. YYYY-MM-DD).
 * Does not mutate the input array.
 */
export function seededShuffle<T>(items: readonly T[], seed: string = DEFAULT_SHUFFLE_SEED): T[] {
  const result = [...items];
  const random = mulberry32(hashStringFnv1a(seed));
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    const tmp = result[i]!;
    result[i] = result[j]!;
    result[j] = tmp;
  }
  return result;
}
