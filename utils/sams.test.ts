import { describe, expect, it, vi } from "bun:test";
import {
  dedupeSamsMatchesByUuid,
  expandSamsTeamUuidFilter,
  getOwnedSamsSportsclubUuids,
  getOwnedSamsTeamUuids,
  isHighlightedSamsTeamWin,
  isPrimarySamsClubRankingTeamName,
  resolveConfiguredSamsSportsclubUuids,
  resolveSamsMatchSeriesLabel,
  resolveSyncedSeasonUuidFromTeams,
  shouldResolveDefaultSamsSportsclubs,
} from "./sams";

describe("isPrimarySamsClubRankingTeamName", () => {
  it("matches VC Müllheim ranking names only", () => {
    expect(isPrimarySamsClubRankingTeamName("VC Müllheim")).toBe(true);
    expect(isPrimarySamsClubRankingTeamName("VC Müllheim 1")).toBe(true);
    expect(isPrimarySamsClubRankingTeamName("Markgräfler Volleys 1")).toBe(
      false,
    );
    expect(isPrimarySamsClubRankingTeamName("Herren 1")).toBe(false);
    expect(isPrimarySamsClubRankingTeamName(undefined)).toBe(false);
  });
});

describe("resolveConfiguredSamsSportsclubUuids", () => {
  it("returns the configured club UUIDs in a stable order", () => {
    const result = resolveConfiguredSamsSportsclubUuids([
      { nameSlug: "markgraefler-volleys", sportsclubUuid: "club-b" },
      { nameSlug: "vc-muellheim", sportsclubUuid: "club-a" },
      { nameSlug: "other-club", sportsclubUuid: "club-c" },
      { nameSlug: "vc-muellheim", sportsclubUuid: "club-a" },
    ]);

    expect(result).toEqual(["club-a", "club-b"]);
  });
});

describe("shouldResolveDefaultSamsSportsclubs", () => {
  it("keeps dual-club defaults unless an explicit sportsclub filter replaces them", () => {
    expect(shouldResolveDefaultSamsSportsclubs({})).toBe(true);
    expect(shouldResolveDefaultSamsSportsclubs({ team: "team-a" })).toBe(true);
    expect(shouldResolveDefaultSamsSportsclubs({ league: "league-a" })).toBe(
      true,
    );
    expect(shouldResolveDefaultSamsSportsclubs({ sportsclub: "club-a" })).toBe(
      false,
    );
  });
});

describe("resolveSyncedSeasonUuidFromTeams", () => {
  it("returns the unanimous season UUID when all teams agree", () => {
    expect(
      resolveSyncedSeasonUuidFromTeams([
        { seasonUuid: "season-a" },
        { seasonUuid: "season-a" },
      ]),
    ).toBe("season-a");
  });

  it("returns the majority season UUID", () => {
    expect(
      resolveSyncedSeasonUuidFromTeams([
        { seasonUuid: "season-a" },
        { seasonUuid: "season-a" },
        { seasonUuid: "season-b" },
      ]),
    ).toBe("season-a");
  });

  it("breaks ties by most recently updated team", () => {
    expect(
      resolveSyncedSeasonUuidFromTeams([
        { seasonUuid: "season-a", updatedAt: "2026-01-01T00:00:00.000Z" },
        { seasonUuid: "season-b", updatedAt: "2026-02-01T00:00:00.000Z" },
      ]),
    ).toBe("season-b");
  });

  it("calls onDisagreement when multiple seasons are present", () => {
    const onDisagreement = vi.fn();
    resolveSyncedSeasonUuidFromTeams(
      [{ seasonUuid: "season-a" }, { seasonUuid: "season-b" }],
      {
        onDisagreement,
      },
    );
    expect(onDisagreement).toHaveBeenCalledWith(["season-a", "season-b"]);
  });

  it("returns undefined when no team has a season UUID", () => {
    expect(
      resolveSyncedSeasonUuidFromTeams([{}, { seasonUuid: null }]),
    ).toBeUndefined();
  });
});

describe("owned SAMS UUID helpers", () => {
  it("derives team and sportsclub ownership sets from UUIDs", () => {
    const teams = [
      { uuid: "team-1", sportsclubUuid: "club-a" },
      { uuid: "team-2", sportsclubUuid: "club-b" },
      { uuid: "team-3", sportsclubUuid: "club-a" },
    ];

    expect([...getOwnedSamsTeamUuids(teams)]).toEqual([
      "team-1",
      "team-2",
      "team-3",
    ]);
    expect([...getOwnedSamsSportsclubUuids(teams)]).toEqual([
      "club-a",
      "club-b",
    ]);
  });

  it("includes seasonal cup alias UUIDs in owned team set", () => {
    const teams = [
      {
        uuid: "league-team",
        sportsclubUuid: "club-a",
        aliases: [
          { uuid: "cup-alias-1", seasonUuid: "season-a" },
          {
            uuid: "cup-alias-2",
            seasonUuid: "season-a",
            competitionUuid: "comp-1",
          },
        ],
      },
      { uuid: "league-team-2", sportsclubUuid: "club-a" },
    ];

    expect([...getOwnedSamsTeamUuids(teams)].sort()).toEqual([
      "cup-alias-1",
      "cup-alias-2",
      "league-team",
      "league-team-2",
    ]);
  });
});

describe("expandSamsTeamUuidFilter", () => {
  const teams = [
    {
      uuid: "league-team",
      aliases: [
        { uuid: "cup-alias", seasonUuid: "season-a" },
        { uuid: "cup-alias-2", seasonUuid: "season-a" },
      ],
    },
  ];

  it("expands a parent UUID to include aliases", () => {
    expect([...expandSamsTeamUuidFilter("league-team", teams)].sort()).toEqual([
      "cup-alias",
      "cup-alias-2",
      "league-team",
    ]);
  });

  it("expands an alias UUID to include the parent and sibling aliases", () => {
    expect([...expandSamsTeamUuidFilter("cup-alias", teams)].sort()).toEqual([
      "cup-alias",
      "cup-alias-2",
      "league-team",
    ]);
  });

  it("keeps an unknown UUID as a single-element set", () => {
    expect([...expandSamsTeamUuidFilter("unknown", teams)]).toEqual([
      "unknown",
    ]);
  });
});

describe("isHighlightedSamsTeamWin", () => {
  const teams = [
    {
      uuid: "league-team",
      aliases: [{ uuid: "cup-alias", seasonUuid: "season-a" }],
    },
    { uuid: "other-club-team" },
  ];
  const ownedTeamUuids = getOwnedSamsTeamUuids(teams);

  it("counts a cup alias win for the highlighted parent team", () => {
    expect(
      isHighlightedSamsTeamWin("cup-alias", {
        highlightTeamUuid: "league-team",
        ownedTeamUuids,
        teams,
      }),
    ).toBe(true);
  });

  it("does not treat another club team's win as a highlighted-team win", () => {
    expect(
      isHighlightedSamsTeamWin("other-club-team", {
        highlightTeamUuid: "league-team",
        ownedTeamUuids,
        teams,
      }),
    ).toBe(false);
  });

  it("uses club ownership when no highlight team is set", () => {
    expect(
      isHighlightedSamsTeamWin("other-club-team", {
        ownedTeamUuids,
        teams,
      }),
    ).toBe(true);
  });
});

describe("resolveSamsMatchSeriesLabel", () => {
  it("prefers competitionName over leagueName", () => {
    expect(
      resolveSamsMatchSeriesLabel({
        competitionName: "Verbandspokal Herren",
        leagueName: "Bezirksliga",
      }),
    ).toBe("Verbandspokal Herren");
  });

  it("falls back to leagueName", () => {
    expect(resolveSamsMatchSeriesLabel({ leagueName: "Bezirksliga" })).toBe(
      "Bezirksliga",
    );
  });
});

describe("dedupeSamsMatchesByUuid", () => {
  it("keeps the first occurrence of each UUID and preserves UUID-less entries", () => {
    const result = dedupeSamsMatchesByUuid([
      { uuid: "match-1", label: "first" },
      { uuid: "match-1", label: "duplicate" },
      { uuid: undefined, label: "no-uuid-a" },
      { uuid: undefined, label: "no-uuid-b" },
      { uuid: "match-2", label: "second" },
    ]);

    expect(result).toEqual([
      { uuid: "match-1", label: "first" },
      { uuid: undefined, label: "no-uuid-a" },
      { uuid: undefined, label: "no-uuid-b" },
      { uuid: "match-2", label: "second" },
    ]);
  });
});
