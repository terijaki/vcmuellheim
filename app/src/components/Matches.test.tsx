import { MantineProvider } from "@mantine/core";
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "bun:test";
import type { LeagueMatch } from "@/lambda/sams/types";

vi.mock("../hooks/dataQueries", () => ({
  useSamsTeams: vi.fn(() => ({ data: undefined })),
}));

vi.mock("./MapsLink", () => ({
  default: () => createElement("span", { "data-maps-link": "true" }),
}));

import Matches from "./Matches";

function renderMatches(ui: ReactElement): string {
  return renderToStaticMarkup(createElement(MantineProvider, null, ui));
}

function cupWinMatch(): LeagueMatch {
  return {
    uuid: "cup-match-1",
    date: "2026-03-01",
    hasResult: true,
    competitionName: "Pokal",
    team1: {
      uuid: "team-a-cup",
      name: "VC Müllheim 1",
      sportsclubUuid: "club-a",
    },
    team2: { uuid: "opp-1", name: "Gegner", sportsclubUuid: "club-b" },
    result: {
      winner: "team-a-cup",
      setPoints: "3:1",
      sets: [
        { number: 1, ballPoints: "25:20" },
        { number: 2, ballPoints: "25:18" },
        { number: 3, ballPoints: "20:25" },
        { number: 4, ballPoints: "25:22" },
      ],
    },
  };
}

describe("Matches", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("bolds a cup subteam alias and highlights the win when ownedTeamUuids includes the alias", () => {
    const html = renderMatches(
      createElement(Matches, {
        type: "past",
        matches: [cupWinMatch()],
        ownedTeamUuids: ["team-a", "team-a-cup"],
        leagueNameByUuid: { l1: "BL" },
      }),
    );

    expect(html).toContain('data-team1-uuid="team-a-cup"');
    expect(html).toMatch(
      /style="[^"]*font-weight:bold[^"]*"[^>]*data-team1-uuid="team-a-cup"/,
    );
    expect(html).toContain("🏆");
    expect(html).toContain("color:turquoise");
  });

  it("does not bold or win-highlight a cup alias missing from ownedTeamUuids", () => {
    const html = renderMatches(
      createElement(Matches, {
        type: "past",
        matches: [cupWinMatch()],
        ownedTeamUuids: ["team-a"],
        leagueNameByUuid: { l1: "BL" },
      }),
    );

    expect(html).toContain('data-team1-uuid="team-a-cup"');
    expect(html).not.toMatch(
      /style="[^"]*font-weight:bold[^"]*"[^>]*data-team1-uuid="team-a-cup"/,
    );
    expect(html).not.toContain("🏆");
    expect(html).not.toContain("color:turquoise");
  });
});
