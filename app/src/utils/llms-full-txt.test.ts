import { describe, expect, it } from "bun:test";
import { buildLlmsFullTxt } from "./llms-full-txt";

describe("buildLlmsFullTxt", () => {
  it("expands club overview with teams, training, events, matches, and news", () => {
    const text = buildLlmsFullTxt({
      teams: [
        {
          name: "Team A",
          slug: "team-a",
          league: "Beispiel Liga",
          ageGroup: "Erwachsene",
          trainerIds: ["coach-1"],
          trainingSchedules: [
            {
              days: [1, 3],
              startTime: "18:00",
              endTime: "20:00",
              locationId: "loc-1",
            },
          ],
        },
        { name: "Team B", slug: "team-b" },
      ],
      locations: [
        {
          id: "loc-1",
          name: "Sporthalle Nord",
          street: "Musterweg 1",
          postal: "79379",
          city: "Müllheim",
        },
      ],
      coaches: [
        { id: "coach-1", name: "Coach A", proxyEmail: "coach-a@example.com" },
      ],
      events: [
        {
          id: "22222222-2222-2222-2222-222222222222",
          title: "Vereinsabend",
          startDate: "2026-04-01T18:00:00.000Z",
          location: "Vereinsheim",
        },
      ],
      matches: [
        {
          date: "2026-03-10",
          time: "19:00",
          team1Name: "Team A",
          team2Name: "Team B",
          locationName: "Sporthalle Nord",
          isHomeGame: true,
        },
      ],
      news: [
        {
          id: "11111111-1111-1111-1111-111111111111",
          title: "Saisonstart",
          excerpt: "Kurzfassung",
          createdAt: "2026-03-01T10:00:00.000Z",
        },
      ],
    });

    expect(text).toContain("VC Müllheim");
    expect(text).toContain("Probetraining");
    expect(text).toContain("Team A");
    expect(text).toContain("Beispiel Liga");
    expect(text).toContain("Erwachsene");
    expect(text).toContain("/teams/team-a");
    expect(text).toContain("Sporthalle Nord");
    expect(text).toContain("Musterweg 1");
    expect(text).toContain("Coach A");
    expect(text).toContain("coach-a@example.com");
    expect(text).toContain("Vereinsabend");
    expect(text).toContain("Heim");
    expect(text).toContain("Saisonstart");
    expect(text).toContain("/llms.txt");
    expect(text).toContain("/rss.xml");
    expect(text).toContain("info@vcmuellheim.de");
    expect(text).not.toMatch(/Nachname|Vorname/);
  });

  it("handles empty data without crashing", () => {
    const text = buildLlmsFullTxt({
      teams: [],
      locations: [],
      coaches: [],
      events: [],
      matches: [],
      news: [],
    });
    expect(text).toContain("Keine anstehenden Vereinsveranstaltungen.");
    expect(text).toContain("Keine anstehenden Spiele geladen.");
    expect(text).toContain("Keine veröffentlichten News.");
  });
});
