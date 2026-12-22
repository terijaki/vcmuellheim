import {
  compareTeamsByLeagueLevel,
  resolveTeamLeagueRank,
} from "@utils/team-league-order";
import type {
  AppTabelleLeagueInput,
  SamsLeagueRankingProjectionInput,
  SamsTeamInput,
} from "@/lib/db/schemas";
import { padLeagueSortLevel } from "./sort-keys";

export type TabelleTeamSource = Pick<
  SamsTeamInput,
  | "uuid"
  | "sportsclubUuid"
  | "leagueUuid"
  | "leagueName"
  | "leagueHierarchyLevel"
  | "seasonUuid"
  | "seasonName"
>;

export type TabelleRankingSource = Pick<
  SamsLeagueRankingProjectionInput,
  "leagueUuid" | "seasonUuid" | "leagueName" | "seasonName" | "teams"
>;

export type AppTabelleLeagueRecord = Omit<AppTabelleLeagueInput, "type"> & {
  type: "apptabelle";
};

/**
 * DynamoDB list order for Tabelle leagues. Rank is zero-padded; equal ranks
 * break ties on German-lowercased league name, then league UUID — matching
 * `compareTeamsByLeagueLevel` (leagues have no gender).
 */
export function buildLeagueSortKey(league: {
  leagueUuid: string;
  leagueName: string;
  leagueHierarchyLevel?: number;
}): string {
  const rank = padLeagueSortLevel(resolveTeamLeagueRank(league));
  const nameKey = league.leagueName.trim().toLocaleLowerCase("de");
  return `${rank}#${nameKey}#${league.leagueUuid}`;
}

export function buildTabelleProjection(input: {
  datasetId: string;
  seasonUuid: string;
  seasonName?: string;
  updatedAt: string;
  ttl: number;
  configuredSportsclubUuids: ReadonlySet<string>;
  teams: readonly TabelleTeamSource[];
  rankingsByLeagueUuid: ReadonlyMap<string, TabelleRankingSource>;
}): AppTabelleLeagueRecord[] {
  const ownedTeams = input.teams.filter((team) =>
    input.configuredSportsclubUuids.has(team.sportsclubUuid),
  );

  const leagues = new Map<
    string,
    {
      leagueUuid: string;
      leagueName: string;
      leagueHierarchyLevel?: number;
      ownedTeamUuids: string[];
      firstSeenOrder: number;
    }
  >();

  for (const [index, team] of ownedTeams.entries()) {
    const existing = leagues.get(team.leagueUuid);
    if (existing) {
      if (!existing.ownedTeamUuids.includes(team.uuid)) {
        existing.ownedTeamUuids.push(team.uuid);
      }
      if (
        existing.leagueHierarchyLevel === undefined &&
        team.leagueHierarchyLevel !== undefined
      ) {
        existing.leagueHierarchyLevel = team.leagueHierarchyLevel;
      }
      continue;
    }
    leagues.set(team.leagueUuid, {
      leagueUuid: team.leagueUuid,
      leagueName: team.leagueName,
      ...(team.leagueHierarchyLevel !== undefined
        ? { leagueHierarchyLevel: team.leagueHierarchyLevel }
        : {}),
      ownedTeamUuids: [team.uuid],
      firstSeenOrder: index,
    });
  }

  const orderedLeagues = [...leagues.values()].sort((left, right) => {
    const byLeague = compareTeamsByLeagueLevel(
      {
        name: left.leagueName,
        leagueName: left.leagueName,
        leagueHierarchyLevel: left.leagueHierarchyLevel,
      },
      {
        name: right.leagueName,
        leagueName: right.leagueName,
        leagueHierarchyLevel: right.leagueHierarchyLevel,
      },
    );
    if (byLeague !== 0) return byLeague;
    return left.firstSeenOrder - right.firstSeenOrder;
  });

  const records: AppTabelleLeagueRecord[] = [];
  for (const league of orderedLeagues) {
    const ranking = input.rankingsByLeagueUuid.get(league.leagueUuid);
    if (!ranking) continue;

    records.push({
      datasetId: input.datasetId,
      leagueSortKey: buildLeagueSortKey(league),

      type: "apptabelle",
      leagueUuid: league.leagueUuid,
      leagueName: ranking.leagueName ?? league.leagueName,
      ...(league.leagueHierarchyLevel !== undefined
        ? { leagueHierarchyLevel: league.leagueHierarchyLevel }
        : {}),
      seasonUuid: input.seasonUuid,
      seasonName: ranking.seasonName ?? input.seasonName,
      teams: ranking.teams,
      ownedTeamUuids: [...league.ownedTeamUuids].sort((a, b) =>
        a.localeCompare(b),
      ),
      updatedAt: input.updatedAt,
      ttl: input.ttl,
    });
  }

  return records;
}
