/** Fields used to order live-ticker cards (ongoing first, then by scheduled start). */
export type LiveTickerMatchSortKey = {
  matchUuid: string;
  isFinished: boolean;
  matchDate?: string | null;
  matchTime?: string | null;
};

/** Build a stable sort key: calendar date, wall-clock time, then match id. */
export function liveTickerMatchStartSortKey(
  match: LiveTickerMatchSortKey,
): string {
  return `${match.matchDate ?? ""}${match.matchTime ?? ""}`;
}

/**
 * Ongoing matches (started, not finished) before today's finished ones;
 * within each group, sort by start time then match uuid.
 */
export function compareLiveTickerMatches(
  a: LiveTickerMatchSortKey,
  b: LiveTickerMatchSortKey,
): number {
  const aOngoing = !a.isFinished;
  const bOngoing = !b.isFinished;
  if (aOngoing !== bOngoing) {
    return aOngoing ? -1 : 1;
  }

  const byStart = liveTickerMatchStartSortKey(a).localeCompare(
    liveTickerMatchStartSortKey(b),
  );
  if (byStart !== 0) {
    return byStart;
  }

  return a.matchUuid.localeCompare(b.matchUuid);
}

export function sortLiveTickerMatches<T extends LiveTickerMatchSortKey>(
  matches: readonly T[],
): T[] {
  return [...matches].sort(compareLiveTickerMatches);
}
