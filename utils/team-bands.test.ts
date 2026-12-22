import { describe, expect, it } from "bun:test";
import {
  bandFilterOptions,
  groupTeamsByBand,
  resolveTeamBand,
  TEAM_BAND_LABELS,
} from "./team-bands";

describe("resolveTeamBand", () => {
  it("puts isYouth teams in youth even when they have a league", () => {
    expect(
      resolveTeamBand({ name: "U18", isYouth: true, league: "Jugendliga" }),
    ).toBe("youth");
  });

  it("treats missing isYouth as false", () => {
    expect(resolveTeamBand({ name: "Hobby", league: undefined })).toBe(
      "freizeit",
    );
    expect(resolveTeamBand({ name: "Damen 1", league: "Oberliga" })).toBe(
      "liga",
    );
  });
});

describe("groupTeamsByBand", () => {
  const teams = [
    { name: "Hobby", gender: "mixed", league: undefined, isYouth: false },
    { name: "Jugend Mädchen", gender: "female", isYouth: true },
    { name: "Damen 1", gender: "female", league: "Oberliga" },
    { name: "Herren 1", gender: "male", league: "Landesliga" },
    {
      name: "Blockbuster",
      gender: "mixed",
      league: "irgendwas",
      isYouth: true,
    },
  ];

  it("returns only non-empty bands in display order", () => {
    const groups = groupTeamsByBand(teams);
    expect(groups.map((g) => g.id)).toEqual(["liga", "youth", "freizeit"]);
    expect(groups[0]?.label).toBe(TEAM_BAND_LABELS.liga);
    expect(groups[0]?.teams.map((t) => t.name)).toEqual([
      "Damen 1",
      "Herren 1",
    ]);
    // Named unknown league sorts before missing league within the youth band.
    expect(groups[1]?.teams.map((t) => t.name)).toEqual([
      "Blockbuster",
      "Jugend Mädchen",
    ]);
    expect(groups[2]?.teams.map((t) => t.name)).toEqual(["Hobby"]);
  });

  it("omits empty bands from filter options", () => {
    const onlyLiga = groupTeamsByBand([
      { name: "Damen 1", gender: "female", league: "Oberliga" },
    ]);
    expect(bandFilterOptions(onlyLiga).map((o) => o.value)).toEqual([
      "all",
      "liga",
    ]);
  });

  it("uses short band labels without suffixes", () => {
    expect(TEAM_BAND_LABELS).toEqual({
      liga: "Ligabetrieb",
      youth: "Jugend",
      freizeit: "Freizeit",
    });
    const groups = groupTeamsByBand(teams);
    expect(bandFilterOptions(groups).map((o) => o.label)).toEqual([
      "Alle",
      "Ligabetrieb",
      "Jugend",
      "Freizeit",
    ]);
  });
});
