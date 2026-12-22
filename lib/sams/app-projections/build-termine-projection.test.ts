import { describe, expect, it } from "bun:test";
import { buildTermineProjection } from "./build-termine-projection";

describe("buildTermineProjection", () => {
  it("builds date-sorted match rows for configured clubs with display metadata", () => {
    const projection = buildTermineProjection({
      datasetId: "current",
      updatedAt: "2026-09-09T12:00:00.000Z",
      ttl: 1_800_000_000,
      configuredSportsclubUuids: new Set(["club-vcm"]),
      ownedTeamUuids: new Set(["team-vcm-1"]),
      leagueNameByUuid: new Map([["league-bezirk", "Bezirksliga"]]),
      matches: [
        {
          uuid: "match-away",
          date: "2026-10-02T18:00:00.000Z",
          time: "18:00",
          leagueUuid: "league-bezirk",
          seasonUuid: "season-26",
          team1: {
            uuid: "team-opp",
            name: "Opponent",
            sportsclubUuid: "club-opp",
          },
          team2: {
            uuid: "team-vcm-1",
            name: "VC Müllheim 1",
            sportsclubUuid: "club-vcm",
          },
          host: "team-opp",
          location: { uuid: "loc-1", name: "Halle Opp" },
          hasResult: false,
        },
        {
          uuid: "match-home-past",
          date: "2026-09-01T18:00:00.000Z",
          time: "18:00",
          leagueUuid: "league-bezirk",
          seasonUuid: "season-26",
          team1: {
            uuid: "team-vcm-1",
            name: "VC Müllheim 1",
            sportsclubUuid: "club-vcm",
          },
          team2: {
            uuid: "team-opp",
            name: "Opponent",
            sportsclubUuid: "club-opp",
          },
          host: "team-vcm-1",
          hasResult: true,
          result: { winner: "team-vcm-1", setPoints: "3:1" },
        },
        {
          uuid: "match-unrelated",
          date: "2026-10-03T18:00:00.000Z",
          leagueUuid: "league-other",
          seasonUuid: "season-26",
          team1: { uuid: "a", name: "A", sportsclubUuid: "club-a" },
          team2: { uuid: "b", name: "B", sportsclubUuid: "club-b" },
          host: "a",
          hasResult: false,
        },
      ],
    });

    // F# (future) sorts before P# (past) so each range can be queried by SK prefix.
    expect(projection.map((match) => match.matchUuid)).toEqual([
      "match-away",
      "match-home-past",
    ]);
    expect(projection[0]?.matchSortKey.startsWith("F#")).toBe(true);
    expect(projection[0]?.isHomeGame).toBe(false);
    expect(projection[0]?.leagueName).toBe("Bezirksliga");
  });

  it("keeps competition matches with competitionName and no leagueUuid", () => {
    const projection = buildTermineProjection({
      datasetId: "current",
      updatedAt: "2026-01-01T00:00:00.000Z",
      ttl: 1,
      configuredSportsclubUuids: new Set(["club-vcm"]),
      ownedTeamUuids: new Set(["team-vcm-1", "cup-alias-vcm"]),
      leagueNameByUuid: new Map<string, string>(),
      matches: [
        {
          uuid: "cup-1",
          date: "2026-11-01",
          time: "18:00",
          series: "competition",
          competitionUuid: "comp-1",
          competitionName: "Verbandspokal Herren",
          seasonUuid: "season-1",
          team1: {
            uuid: "cup-alias-vcm",
            name: "VC Müllheim 1",
            sportsclubUuid: "club-vcm",
          },
          team2: {
            uuid: "cup-opp",
            name: "Gegner",
            sportsclubUuid: "club-opp",
          },
          hasResult: false,
        },
      ],
    });

    expect(projection).toHaveLength(1);
    expect(projection[0]?.competitionName).toBe("Verbandspokal Herren");
    expect(projection[0]?.series).toBe("competition");
    expect(projection[0]?.leagueUuid).toBeUndefined();
    expect(projection[0]?.ownedTeamUuids).toEqual(["cup-alias-vcm"]);
  });

  it("marks Heimspiele from SAMS host, not team1 order", () => {
    const projection = buildTermineProjection({
      datasetId: "current",
      updatedAt: "2026-09-09T12:00:00.000Z",
      ttl: 1_800_000_000,
      configuredSportsclubUuids: new Set(["club-vcm"]),
      ownedTeamUuids: new Set(["team-vcm-1"]),
      leagueNameByUuid: new Map<string, string>(),
      matches: [
        {
          uuid: "away-as-team1",
          date: "2026-10-11T11:00:00.000Z",
          team1: {
            uuid: "team-vcm-1",
            name: "VC Müllheim 1",
            sportsclubUuid: "club-vcm",
          },
          team2: {
            uuid: "team-todtnau",
            name: "TV Todtnau",
            sportsclubUuid: "club-todtnau",
          },
          host: "team-host-elsewhere",
          location: { uuid: "loc-badmatte", name: "Sporthalle Badmatte" },
          hasResult: false,
        },
        {
          uuid: "home-as-team2",
          date: "2026-10-12T14:00:00.000Z",
          team1: {
            uuid: "team-guest",
            name: "Guest",
            sportsclubUuid: "club-guest",
          },
          team2: {
            uuid: "team-vcm-1",
            name: "VC Müllheim 1",
            sportsclubUuid: "club-vcm",
          },
          host: "team-vcm-1",
          location: { uuid: "loc-home", name: "Halle Müllheim" },
          hasResult: false,
        },
      ],
    });

    expect(
      projection.find((m) => m.matchUuid === "away-as-team1")?.isHomeGame,
    ).toBe(false);
    expect(
      projection.find((m) => m.matchUuid === "home-as-team2")?.isHomeGame,
    ).toBe(true);
  });

  it("is idempotent for the same match set", () => {
    const input = {
      datasetId: "current" as const,
      updatedAt: "2026-09-09T12:00:00.000Z",
      ttl: 1_800_000_000,
      configuredSportsclubUuids: new Set(["club-vcm"]),
      ownedTeamUuids: new Set(["team-vcm-1"]),
      leagueNameByUuid: new Map<string, string>(),
      matches: [
        {
          uuid: "match-1",
          date: "2026-10-02T18:00:00.000Z",
          team1: { uuid: "team-vcm-1", name: "VC", sportsclubUuid: "club-vcm" },
          team2: { uuid: "team-opp", name: "Opp", sportsclubUuid: "club-opp" },
          host: "team-vcm-1",
          hasResult: false,
        },
      ],
    };

    expect(buildTermineProjection(input)).toEqual(
      buildTermineProjection(input),
    );
  });
});
