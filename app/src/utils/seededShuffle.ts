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
export function seededShuffle<T>(
  items: readonly T[],
  seed: string = DEFAULT_SHUFFLE_SEED,
): T[] {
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

/**
 * Deterministic daily pick of one S3 key from a team's picture list.
 * Keyed by `${seed}:${teamId}` so the same team keeps the same photo for a
 * given calendar-day seed, independently of other teams.
 * Returns `undefined` when the list is empty/undefined; the sole item when length is 1.
 */
export function pickDailyTeamPictureKey(
  pictureS3Keys: readonly string[] | undefined,
  teamId: string,
  seed: string = DEFAULT_SHUFFLE_SEED,
): string | undefined {
  if (!pictureS3Keys || pictureS3Keys.length === 0) return undefined;
  if (pictureS3Keys.length === 1) return pictureS3Keys[0];
  const random = mulberry32(hashStringFnv1a(`${seed}:${teamId}`));
  const index = Math.floor(random() * pictureS3Keys.length);
  return pictureS3Keys[index];
}
