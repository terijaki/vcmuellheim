import { describe, expect, it } from "bun:test";
import {
  compareTeamsByLeagueLevel,
  leagueRankFromName,
  NO_LEAGUE_RANK,
  sortTeamsByLeagueLevel,
  UNKNOWN_LEAGUE_RANK,
} from "./team-league-order";

describe("leagueRankFromName", () => {
  it("ranks Verbandsliga above Landesliga and Bezirksliga", () => {
    const verband = leagueRankFromName("Verbandsliga");
    const landes = leagueRankFromName("Landesliga");
    const bezirk = leagueRankFromName("Bezirksliga");

    expect(verband).toBeLessThan(landes);
    expect(landes).toBeLessThan(bezirk);
  });

  it("ranks the national and regional ladder from top downwards", () => {
    const ranks = [
      leagueRankFromName("1. Bundesliga"),
      leagueRankFromName("2. Bundesliga"),
      leagueRankFromName("3. Liga"),
      leagueRankFromName("Regionalliga Süd"),
      leagueRankFromName("Oberliga Baden"),
      leagueRankFromName("Verbandsliga"),
      leagueRankFromName("Landesliga"),
      leagueRankFromName("Bezirksliga"),
      leagueRankFromName("Bezirksklasse"),
      leagueRankFromName("Kreisliga"),
      leagueRankFromName("Kreisklasse"),
    ];

    for (let index = 0; index < ranks.length - 1; index++) {
      expect(ranks[index]).toBeLessThan(ranks[index + 1]!);
    }
  });

  it("recognizes common abbreviations and spacing variants", () => {
    expect(leagueRankFromName("2.BL")).toBe(
      leagueRankFromName("2. Bundesliga"),
    );
    expect(leagueRankFromName("VL")).toBe(leagueRankFromName("Verbandsliga"));
    expect(leagueRankFromName("3.Liga")).toBe(leagueRankFromName("3. Liga"));
  });

  it("places unknown league names after known leagues and before no league", () => {
    expect(leagueRankFromName("Hobby Cup")).toBe(UNKNOWN_LEAGUE_RANK);
    expect(UNKNOWN_LEAGUE_RANK).toBeGreaterThan(
      leagueRankFromName("Kreisklasse"),
    );
    expect(leagueRankFromName(undefined)).toBe(NO_LEAGUE_RANK);
    expect(leagueRankFromName("")).toBe(NO_LEAGUE_RANK);
    expect(leagueRankFromName("   ")).toBe(NO_LEAGUE_RANK);
  });
});

describe("sortTeamsByLeagueLevel", () => {
  it("sorts CMS teams by league name level with no-league last", () => {
    const sorted = sortTeamsByLeagueLevel([
      { name: "Jugend", league: undefined },
      { name: "Herren 2", league: "Bezirksliga" },
      { name: "Herren 1", league: "Verbandsliga" },
      { name: "Hobby", league: null },
      { name: "Herren 3", league: "Landesliga" },
    ]);

    expect(sorted.map((team) => team.name)).toEqual([
      "Herren 1",
      "Herren 3",
      "Herren 2",
      "Hobby",
      "Jugend",
    ]);
  });

  it("prefers leagueHierarchyLevel over league name parsing", () => {
    const sorted = sortTeamsByLeagueLevel([
      { name: "A", leagueName: "Verbandsliga", leagueHierarchyLevel: 8 },
      { name: "B", leagueName: "Landesliga", leagueHierarchyLevel: 2 },
    ]);

    expect(sorted.map((team) => team.name)).toEqual(["B", "A"]);
  });

  it("uses gender then German name as stable tie-breakers at the same level", () => {
    const sorted = sortTeamsByLeagueLevel([
      { name: "Herren 1", gender: "male", league: "Verbandsliga" },
      { name: "Damen 2", gender: "female", league: "Verbandsliga" },
      { name: "Damen 1", gender: "female", league: "Verbandsliga" },
      { name: "Mix", gender: "mixed", league: "Verbandsliga" },
    ]);

    expect(sorted.map((team) => team.name)).toEqual([
      "Damen 1",
      "Damen 2",
      "Herren 1",
      "Mix",
    ]);
  });

  it("does not mutate the input array", () => {
    const input = [
      { name: "B", league: "Landesliga" },
      { name: "A", league: "Verbandsliga" },
    ];
    const copy = [...input];

    sortTeamsByLeagueLevel(input);

    expect(input).toEqual(copy);
  });
});

describe("compareTeamsByLeagueLevel", () => {
  it("orders Verbandsliga before Landesliga for equal genders and names aside", () => {
    expect(
      compareTeamsByLeagueLevel(
        { name: "A", league: "Verbandsliga" },
        { name: "B", league: "Landesliga" },
      ),
    ).toBeLessThan(0);
  });
});
