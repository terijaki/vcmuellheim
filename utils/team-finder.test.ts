import { describe, expect, it } from "vitest";
import {
  availableExperiences,
  genderOptionsForExperience,
  matchingTeamsForFinder,
  nextFinderStep,
  TEAM_EXPERIENCE_LABELS,
} from "./team-finder";

const sampleTeams = [
  { name: "Damen 1", gender: "female" as const, league: "Oberliga", isYouth: false },
  { name: "Herren 1", gender: "male" as const, league: "Landesliga", isYouth: false },
  { name: "Hobby", gender: "mixed" as const, isYouth: false },
  { name: "Jugend Mädchen", gender: "female" as const, isYouth: true },
  { name: "Jugend Jungs", gender: "male" as const, isYouth: true, league: "Jugendliga" },
  { name: "Blockbuster", gender: "mixed" as const, isYouth: true },
];

describe("team finder decision tree", () => {
  it("hides experience buckets with no teams", () => {
    const ligaOnly = sampleTeams.filter((t) => t.league && !t.isYouth);
    expect(availableExperiences(ligaOnly)).toEqual(["liga"]);
  });

  it("prioritizes isYouth over league for the youth bucket", () => {
    const youth = matchingTeamsForFinder(sampleTeams, "youth");
    expect(youth.map((t) => t.name)).toContain("Jugend Jungs");
    expect(matchingTeamsForFinder(sampleTeams, "liga").map((t) => t.name)).not.toContain(
      "Jugend Jungs",
    );
  });

  it("skips gender step when a bucket has only one distinct gender", () => {
    expect(genderOptionsForExperience(sampleTeams, "freizeit")).toEqual([]);
    const step = nextFinderStep(sampleTeams, "freizeit");
    expect(step.kind).toBe("results");
    if (step.kind === "results") {
      expect(step.teams.map((t) => t.name)).toEqual(["Hobby"]);
    }
  });

  it("offers only genders that exist in the bucket", () => {
    expect(genderOptionsForExperience(sampleTeams, "liga")).toEqual(["female", "male"]);
    expect(genderOptionsForExperience(sampleTeams, "youth")).toEqual(["female", "male", "mixed"]);
  });

  it("keeps teams without gender reachable", () => {
    const withMissing = [
      ...sampleTeams,
      { name: "Offen", gender: null, league: "Bezirksliga", isYouth: false },
    ];
    const female = matchingTeamsForFinder(withMissing, "liga", "female");
    expect(female.map((t) => t.name)).toEqual(["Damen 1", "Offen"]);
    const male = matchingTeamsForFinder(withMissing, "liga", "male");
    expect(male.map((t) => t.name)).toEqual(["Herren 1", "Offen"]);
  });

  it("has no dead-end experience options for the full sample", () => {
    const step = nextFinderStep(sampleTeams);
    expect(step.kind).toBe("experience");
    if (step.kind !== "experience") return;
    for (const experience of step.options) {
      const after = nextFinderStep(sampleTeams, experience);
      if (after.kind === "results") {
        expect(after.teams.length).toBeGreaterThan(0);
      } else if (after.kind === "gender") {
        expect(after.options.length).toBeGreaterThan(0);
        for (const gender of after.options) {
          const results = nextFinderStep(sampleTeams, experience, gender);
          expect(results.kind).toBe("results");
          if (results.kind === "results") {
            expect(results.teams.length).toBeGreaterThan(0);
          }
        }
      }
    }
  });

  it("uses short Freizeit experience label", () => {
    expect(TEAM_EXPERIENCE_LABELS.freizeit).toBe("Freizeit");
  });
});
