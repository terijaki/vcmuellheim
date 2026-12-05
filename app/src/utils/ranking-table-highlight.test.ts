import { describe, expect, it } from "vite-plus/test";
import { resolveRankingRowHighlight } from "./ranking-table-highlight";

describe("resolveRankingRowHighlight", () => {
  const ownedTeamUuids = new Set(["sams-team-cms", "sams-team-sams-only"]);

  it("uses CMS highlight with team link when CMS team has a slug and linking is enabled", () => {
    const result = resolveRankingRowHighlight({
      teamUuid: "sams-team-cms",
      cmsTeam: { sbvvTeamId: "sams-team-cms", slug: "herren-1" },
      ownedTeamUuids,
      linkToTeamPage: true,
    });

    expect(result).toEqual({
      variant: "cms",
      teamLink: "/teams/herren-1",
    });
  });

  it("uses SAMS-only highlight without a link when the team is owned in SAMS but not in the CMS", () => {
    const result = resolveRankingRowHighlight({
      teamUuid: "sams-team-sams-only",
      ownedTeamUuids,
      linkToTeamPage: true,
    });

    expect(result).toEqual({
      variant: "sams",
      teamLink: null,
    });
  });

  it("does not highlight or link teams outside CMS and SAMS ownership", () => {
    const result = resolveRankingRowHighlight({
      teamUuid: "opponent-team",
      ownedTeamUuids,
      linkToTeamPage: true,
    });

    expect(result).toEqual({
      variant: null,
      teamLink: null,
    });
  });

  it("prefers CMS highlight over SAMS when both match", () => {
    const result = resolveRankingRowHighlight({
      teamUuid: "sams-team-cms",
      cmsTeam: { sbvvTeamId: "sams-team-cms", slug: "damen-1" },
      ownedTeamUuids,
      linkToTeamPage: true,
    });

    expect(result.variant).toBe("cms");
    expect(result.teamLink).toBe("/teams/damen-1");
  });

  it("highlights only the current team on team detail pages without links", () => {
    const result = resolveRankingRowHighlight({
      teamUuid: "sams-team-sams-only",
      ownedTeamUuids,
      currentTeamId: "sams-team-sams-only",
    });

    expect(result).toEqual({
      variant: "cms",
      teamLink: null,
    });
  });
});
