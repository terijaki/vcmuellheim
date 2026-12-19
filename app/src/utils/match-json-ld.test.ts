import { describe, expect, it } from "vite-plus/test";
import type { LeagueMatch } from "@/lambda/sams/types";
import { leagueMatchToSportsEventJsonLd } from "./match-json-ld";

function sampleMatch(overrides: Partial<LeagueMatch> = {}): LeagueMatch {
  return {
    uuid: "match-1",
    date: "2026-03-10",
    time: "19:00",
    hasResult: false,
    team1: { uuid: "t1", name: "Team A" },
    team2: { uuid: "t2", name: "Team B" },
    location: {
      uuid: "loc-1",
      name: "Sporthalle Nord",
      street: "Musterweg 1",
      postal: "79379",
      city: "Müllheim",
    },
    ...overrides,
  };
}

describe("leagueMatchToSportsEventJsonLd", () => {
  it("maps match teams and postal address into SportsEvent JSON-LD", () => {
    const json = leagueMatchToSportsEventJsonLd(sampleMatch({ host: "t1" }), "/termine");
    expect(json).not.toBeNull();
    expect(json?.["@type"]).toBe("SportsEvent");
    expect(json?.homeTeam).toEqual({ "@type": "SportsTeam", name: "Team A" });
    expect(json?.awayTeam).toEqual({ "@type": "SportsTeam", name: "Team B" });
    expect(json?.location).toMatchObject({
      "@type": "Place",
      name: "Sporthalle Nord",
      address: {
        "@type": "PostalAddress",
        streetAddress: "Musterweg 1",
        addressLocality: "Müllheim",
        postalCode: "79379",
        addressCountry: "DE",
      },
    });
    expect(typeof json?.startDate).toBe("string");
  });

  it("uses SAMS host as home team even when host is team2", () => {
    const json = leagueMatchToSportsEventJsonLd(sampleMatch({ host: "t2" }), "/termine");
    expect(json?.homeTeam).toEqual({ "@type": "SportsTeam", name: "Team B" });
    expect(json?.awayTeam).toEqual({ "@type": "SportsTeam", name: "Team A" });
  });

  it("falls back to competitor when SAMS host is missing", () => {
    const json = leagueMatchToSportsEventJsonLd(sampleMatch(), "/termine");
    expect(json?.homeTeam).toBeUndefined();
    expect(json?.awayTeam).toBeUndefined();
    expect(json?.competitor).toEqual([
      { "@type": "SportsTeam", name: "Team A" },
      { "@type": "SportsTeam", name: "Team B" },
    ]);
  });

  it("returns null when date or time is missing", () => {
    expect(leagueMatchToSportsEventJsonLd(sampleMatch({ date: undefined }), "/termine")).toBeNull();
    expect(leagueMatchToSportsEventJsonLd(sampleMatch({ time: undefined }), "/termine")).toBeNull();
  });
});
