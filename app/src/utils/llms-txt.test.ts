import { describe, expect, it } from "vite-plus/test";
import { buildLlmsTxt } from "./llms-txt";

describe("buildLlmsTxt", () => {
  it("lists generic team fixtures and key links", () => {
    const text = buildLlmsTxt([
      { name: "Team A", slug: "team-a", league: "Beispiel Liga" },
      { name: "Team B", slug: "team-b" },
    ]);
    expect(text).toContain("VC Müllheim");
    expect(text).toContain("Probetraining");
    expect(text).toContain("Team A");
    expect(text).toContain("/teams/team-a");
    expect(text).toContain("info@vcmuellheim.de");
    expect(text).toContain("/llms-full.txt");
    expect(text).toContain("/rss.xml");
    expect(text).not.toMatch(/Nachname|Vorname/);
  });
});
