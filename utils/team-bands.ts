import {
  compareTeamsByLeagueLevel,
  type TeamLeagueSortable,
} from "./team-league-order";

/** Public listing bands for the grouped Mannschaften layout. */
export const TEAM_BAND_IDS = ["liga", "youth", "freizeit"] as const;
export type TeamBandId = (typeof TEAM_BAND_IDS)[number];

export type TeamBandFilter = "all" | TeamBandId;

export type TeamBandable = TeamLeagueSortable & {
  isYouth?: boolean | null;
  league?: string | null;
};

export const TEAM_BAND_LABELS: Record<TeamBandId, string> = {
  liga: "Ligabetrieb",
  youth: "Jugend",
  freizeit: "Freizeit",
};

/** Count-neutral subtitles — omit numeric claims that drift when teams change. */
export const TEAM_BAND_SUBTITLES: Record<TeamBandId, string> = {
  liga: "Im Spielbetrieb des Südbadischen Volleyballverbands",
  youth: "Nachwuchs und Einstieg",
  freizeit: "Training ohne Ligadruck",
};

export function isYouthTeam(team: Pick<TeamBandable, "isYouth">): boolean {
  return Boolean(team.isYouth);
}

export function hasLeague(team: Pick<TeamBandable, "league">): boolean {
  return Boolean(team.league?.trim());
}

/**
 * Band assignment: isYouth wins over league so youth teams with a league
 * still land in Jugend.
 */
export function resolveTeamBand(team: TeamBandable): TeamBandId {
  if (isYouthTeam(team)) return "youth";
  if (hasLeague(team)) return "liga";
  return "freizeit";
}

export type TeamBandGroup<T extends TeamBandable> = {
  id: TeamBandId;
  label: string;
  subtitle: string;
  teams: T[];
};

export function groupTeamsByBand<T extends TeamBandable>(
  teams: readonly T[],
): TeamBandGroup<T>[] {
  const buckets: Record<TeamBandId, T[]> = {
    liga: [],
    youth: [],
    freizeit: [],
  };

  for (const team of teams) {
    buckets[resolveTeamBand(team)].push(team);
  }

  const groups: TeamBandGroup<T>[] = [];
  for (const id of TEAM_BAND_IDS) {
    const bandTeams = [...buckets[id]].sort(compareTeamsByLeagueLevel);
    if (bandTeams.length === 0) continue;
    groups.push({
      id,
      label: TEAM_BAND_LABELS[id],
      subtitle: TEAM_BAND_SUBTITLES[id],
      teams: bandTeams,
    });
  }
  return groups;
}

export function bandFilterOptions<T extends TeamBandable>(
  groups: readonly TeamBandGroup<T>[],
): Array<{ value: TeamBandFilter; label: string }> {
  return [
    { value: "all", label: "Alle" },
    ...groups.map((group) => ({
      value: group.id as TeamBandFilter,
      label: group.label,
    })),
  ];
}
