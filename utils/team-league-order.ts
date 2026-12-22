/**
 * Shared club-team ordering by league level (top league first, no league last).
 *
 * Rank resolution:
 * 1. Prefer structured `leagueHierarchyLevel` when present (lower = higher league).
 * 2. Otherwise parse `league` (CMS) or `leagueName` (SAMS) against the German
 *    volleyball ladder.
 * 3. Unknown named leagues sort after known ones; missing/blank league last.
 *
 * Tie-breakers at equal rank: gender (female → male → mixed → other), then
 * `name` via German `localeCompare`.
 */

export const UNKNOWN_LEAGUE_RANK = 10_000;
/** Finite sentinel so equal no-league ranks do not yield NaN in subtraction. */
export const NO_LEAGUE_RANK = 20_000;

export type TeamLeagueSortable = {
  name?: string | null;
  gender?: string | null;
  /** CMS team league label */
  league?: string | null;
  /** SAMS / provider league label */
  leagueName?: string | null;
  /** SAMS structured hierarchy (lower = higher league) */
  leagueHierarchyLevel?: number | null;
};

/** Known ladder — lower rank sorts first. More specific patterns must come first. */
const LEAGUE_NAME_PATTERNS: ReadonlyArray<{ rank: number; pattern: RegExp }> = [
  { rank: 1, pattern: /\b2(?:\.\s*|\s+)?(?:bundesliga|bl)\b/i },
  { rank: 2, pattern: /\b3(?:\.\s*|\s+)?(?:liga|bundesliga)\b/i },
  {
    rank: 0,
    pattern: /\b(?:1(?:\.\s*|\s+)?)?bundesliga\b|\b1(?:\.\s*|\s+)?bl\b|\bbl\b/i,
  },
  { rank: 3, pattern: /\bregionalliga\b|\brl\b/i },
  { rank: 4, pattern: /\boberliga\b|\bol\b/i },
  { rank: 5, pattern: /\bverbandsliga\b|\bvl\b/i },
  { rank: 6, pattern: /\blandesliga\b|\bll\b/i },
  { rank: 7, pattern: /\bbezirksliga\b/i },
  { rank: 8, pattern: /\bbezirksklasse\b/i },
  { rank: 9, pattern: /\bkreisliga\b|\bkl\b/i },
  { rank: 10, pattern: /\bkreisklasse\b|\bkk\b/i },
];

const GENDER_ORDER: Record<string, number> = {
  female: 0,
  male: 1,
  mixed: 2,
};

export function leagueRankFromName(
  leagueName: string | null | undefined,
): number {
  if (leagueName == null) return NO_LEAGUE_RANK;
  const trimmed = leagueName.trim();
  if (trimmed.length === 0) return NO_LEAGUE_RANK;

  for (const { rank, pattern } of LEAGUE_NAME_PATTERNS) {
    if (pattern.test(trimmed)) return rank;
  }
  return UNKNOWN_LEAGUE_RANK;
}

export function resolveTeamLeagueRank(team: TeamLeagueSortable): number {
  if (
    typeof team.leagueHierarchyLevel === "number" &&
    Number.isFinite(team.leagueHierarchyLevel)
  ) {
    return team.leagueHierarchyLevel;
  }
  return leagueRankFromName(team.league ?? team.leagueName);
}

function genderSortKey(gender: string | null | undefined): number {
  if (!gender) return 3;
  return GENDER_ORDER[gender] ?? 3;
}

export function compareTeamsByLeagueLevel(
  a: TeamLeagueSortable,
  b: TeamLeagueSortable,
): number {
  const rankDiff = resolveTeamLeagueRank(a) - resolveTeamLeagueRank(b);
  if (rankDiff !== 0) return rankDiff;

  const genderDiff = genderSortKey(a.gender) - genderSortKey(b.gender);
  if (genderDiff !== 0) return genderDiff;

  return (a.name ?? "").localeCompare(b.name ?? "", "de");
}

export function sortTeamsByLeagueLevel<T extends TeamLeagueSortable>(
  teams: readonly T[],
): T[] {
  return [...teams].sort(compareTeamsByLeagueLevel);
}
