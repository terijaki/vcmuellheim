import type { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import {
  createAppHeimspieleRepository,
  type AppHeimspieleRepository,
} from "./app-heimspiele-repository";
import {
  createAppTabelleRepository,
  type AppTabelleRepository,
} from "./app-tabelle-repository";
import {
  createAppTermineRepository,
  type AppTermineRepository,
} from "./app-termine-repository";
import {
  createSamsClubLogoRepository,
  type SamsClubLogoRepository,
} from "./sams-club-logo-repository";
import {
  createSamsTeamLogoRepository,
  type SamsTeamLogoRepository,
} from "./sams-team-logo-repository";
import {
  createSamsClubsRepository,
  type SamsClubsRepository,
} from "./sams-clubs-repository";
import {
  createSamsRankingProjectionRepository,
  type SamsRankingProjectionRepository,
} from "./sams-ranking-projection-repository";
import {
  createSamsRostersRepository,
  type SamsRostersRepository,
} from "./sams-rosters-repository";
import {
  createSamsScheduleProjectionRepository,
  type SamsScheduleProjectionRepository,
} from "./sams-schedule-projection-repository";
import {
  createSamsTeamsRepository,
  type SamsTeamsRepository,
} from "./sams-teams-repository";

/** Public methods only — class private fields are not part of the processor port. */
type PublicInstance<T> = { [K in keyof T]: T[K] };

export type SamsRepositories = {
  clubs: PublicInstance<SamsClubsRepository>;
  clubLogos: PublicInstance<SamsClubLogoRepository>;
  teamLogos: PublicInstance<SamsTeamLogoRepository>;
  teams: PublicInstance<SamsTeamsRepository>;
  rosters: PublicInstance<SamsRostersRepository>;
  schedules: PublicInstance<SamsScheduleProjectionRepository>;
  rankings: PublicInstance<SamsRankingProjectionRepository>;
  appTabelle: PublicInstance<AppTabelleRepository>;
  appTermine: PublicInstance<AppTermineRepository>;
  appHeimspiele: PublicInstance<AppHeimspieleRepository>;
};

export function createSamsRepositories(
  client: DynamoDBDocumentClient,
  tableName: string,
): SamsRepositories {
  return {
    clubs: createSamsClubsRepository(client, tableName),
    clubLogos: createSamsClubLogoRepository(client, tableName),
    teamLogos: createSamsTeamLogoRepository(client, tableName),
    teams: createSamsTeamsRepository(client, tableName),
    rosters: createSamsRostersRepository(client, tableName),
    schedules: createSamsScheduleProjectionRepository(client, tableName),
    rankings: createSamsRankingProjectionRepository(client, tableName),
    appTabelle: createAppTabelleRepository(client, tableName),
    appTermine: createAppTermineRepository(client, tableName),
    appHeimspiele: createAppHeimspieleRepository(client, tableName),
  };
}
