import { describe, expect, it } from "bun:test";
import { shouldRenderTeamMatchSection, teamHasSamsId } from "./team-sams";

describe("team SAMS schedule visibility", () => {
  it("hides the match section when no SAMS id is configured", () => {
    expect(teamHasSamsId({})).toBe(false);
    expect(teamHasSamsId({ sbvvTeamId: "" })).toBe(false);
    expect(teamHasSamsId({ sbvvTeamId: "   " })).toBe(false);
    expect(shouldRenderTeamMatchSection({ sbvvTeamId: null })).toBe(false);
  });

  it("keeps the match section for teams with a SAMS id", () => {
    expect(shouldRenderTeamMatchSection({ sbvvTeamId: "sams-team-1" })).toBe(
      true,
    );
  });
});
