import { describe, expect, it } from "bun:test";
import {
  availableExperienceLevels,
  getTeamExperienceLevels,
  matchingTeamsForFinder,
  nextFinderStep,
  previousFinderAnswers,
  type FinderAnswers,
  type FinderTeam,
} from "./team-finder";

const sampleTeams: FinderTeam[] = [
  {
    name: "Damen 1",
    gender: "female",
    league: "Oberliga",
    isYouth: false,
    experienceLevels: ["league"],
  },
  {
    name: "Herren 1",
    gender: "male",
    league: "Landesliga",
    isYouth: false,
    experienceLevels: ["league"],
  },
  {
    name: "Freizeit 1",
    gender: "mixed",
    isYouth: false,
    experienceLevels: ["league"],
  },
  {
    name: "Freizeit 2",
    gender: "mixed",
    isYouth: false,
    experienceLevels: ["beginner", "hobby"],
  },
  {
    name: "Jugend Mädchen",
    gender: "female",
    isYouth: true,
    experienceLevels: ["beginner"],
  },
  {
    name: "Jugend Jungs",
    gender: "male",
    isYouth: true,
    league: "Jugendliga",
    experienceLevels: ["beginner", "hobby"],
  },
  {
    name: "Blockbuster",
    gender: "mixed",
    isYouth: true,
    experienceLevels: ["beginner"],
  },
];

function walkLeafTeams(
  teams: readonly FinderTeam[],
  answers: FinderAnswers = {},
): FinderTeam[][] {
  const step = nextFinderStep(teams, answers);
  if (step.kind === "results") return [step.teams];
  if (step.kind === "experience") {
    return step.options.flatMap((experience) =>
      walkLeafTeams(teams, { experience }),
    );
  }
  if (step.kind === "ageScope") {
    return step.options.flatMap((ageScope) =>
      walkLeafTeams(teams, { ...answers, ageScope }),
    );
  }
  return step.options.flatMap((gender) =>
    walkLeafTeams(teams, { ...answers, gender }),
  );
}

describe("getTeamExperienceLevels", () => {
  it("returns explicit CMS values, deduplicated and in canonical order", () => {
    expect(
      getTeamExperienceLevels({
        name: "Mix",
        experienceLevels: ["league", "beginner", "league", "nope"],
      }),
    ).toEqual(["beginner", "league"]);
  });

  it("falls back to league when league is set and experienceLevels is missing", () => {
    expect(
      getTeamExperienceLevels({ name: "Damen 1", league: "Oberliga" }),
    ).toEqual(["league"]);
  });

  it("falls back to beginner for youth teams without a league", () => {
    expect(getTeamExperienceLevels({ name: "Jugend", isYouth: true })).toEqual([
      "beginner",
    ]);
  });

  it("falls back to beginner for youth teams that also have a league", () => {
    expect(
      getTeamExperienceLevels({
        name: "Jugend Jungs",
        isYouth: true,
        league: "Jugendliga",
      }),
    ).toEqual(["beginner"]);
  });

  it("falls back to hobby for recreational adult teams", () => {
    expect(
      getTeamExperienceLevels({ name: "Freizeit", isYouth: false }),
    ).toEqual(["hobby"]);
  });

  it("treats an empty experienceLevels array as unset", () => {
    expect(
      getTeamExperienceLevels({
        name: "Freizeit",
        isYouth: false,
        experienceLevels: [],
      }),
    ).toEqual(["hobby"]);
  });
});

describe("team finder decision tree", () => {
  it("offers only experience levels that match at least one team", () => {
    const ligaOnly = sampleTeams.filter((team) =>
      team.experienceLevels?.includes("league"),
    );
    expect(availableExperienceLevels(ligaOnly)).toEqual(["league"]);
  });

  it("goes straight to gender after league experience without a Ligabetrieb/Freizeit split", () => {
    const step = nextFinderStep(sampleTeams, { experience: "league" });
    expect(step.kind).toBe("gender");
    if (step.kind === "gender") {
      expect(step.options).toEqual(["female", "male", "mixed"]);
      expect(step.labels).toEqual({
        female: "Damen",
        male: "Herren",
        mixed: "Gemischt",
      });
    }
  });

  it("maps live league teams to Damen, Herren and Gemischt", () => {
    const live: FinderTeam[] = [
      {
        name: "Herren 1",
        gender: "male",
        league: "Landesliga",
        experienceLevels: ["league"],
      },
      {
        name: "Damen 1",
        gender: "female",
        league: "Oberliga",
        experienceLevels: ["league"],
      },
      {
        name: "Damen 2",
        gender: "female",
        league: "Bezirksliga",
        experienceLevels: ["league"],
      },
      { name: "Sechs Pistols", gender: "mixed", experienceLevels: ["league"] },
    ];
    expect(nextFinderStep(live, { experience: "league" }).kind).toBe("gender");
    const names = (gender: "female" | "male" | "mixed") => {
      const step = nextFinderStep(live, { experience: "league", gender });
      return step.kind === "results"
        ? step.teams.map((team) => team.name).sort()
        : [];
    };
    expect(names("female")).toEqual(["Damen 1", "Damen 2"]);
    expect(names("male")).toEqual(["Herren 1"]);
    expect(names("mixed")).toEqual(["Sechs Pistols"]);
  });

  it("asks Jugend vs Erwachsene for league experience when youth and adult teams both match", () => {
    const withYouthLeague: FinderTeam[] = [
      ...sampleTeams,
      {
        name: "U18",
        gender: "female",
        isYouth: true,
        experienceLevels: ["league"],
      },
    ];
    expect(nextFinderStep(withYouthLeague, { experience: "league" }).kind).toBe(
      "ageScope",
    );
  });

  it("asks Jugend vs Erwachsene when beginner matches both youth and adult teams", () => {
    const step = nextFinderStep(sampleTeams, { experience: "beginner" });
    expect(step.kind).toBe("ageScope");
    if (step.kind === "ageScope") {
      expect(step.options).toEqual(["youth", "adult"]);
    }
  });

  it("skips the age split when hobby only matches adult teams", () => {
    const hobbyAdultOnly = sampleTeams.filter(
      (team) => !team.isYouth && team.experienceLevels?.includes("hobby"),
    );
    const step = nextFinderStep(hobbyAdultOnly, { experience: "hobby" });
    expect(step.kind).toBe("results");
    if (step.kind === "results") {
      expect(step.teams.map((team) => team.name)).toEqual(["Freizeit 2"]);
    }
  });

  it("skips gender when the remaining bucket has only one distinct gender", () => {
    const step = nextFinderStep(sampleTeams, {
      experience: "hobby",
      ageScope: "adult",
    });
    expect(step.kind).toBe("results");
    if (step.kind === "results") {
      expect(step.teams.map((team) => team.name)).toEqual(["Freizeit 2"]);
    }
  });

  it("uses youth gender labels when the remaining subset is all youth", () => {
    const step = nextFinderStep(sampleTeams, {
      experience: "beginner",
      ageScope: "youth",
    });
    expect(step.kind).toBe("gender");
    if (step.kind === "gender") {
      expect(step.options).toEqual(["female", "male", "mixed"]);
      expect(step.labels).toEqual({
        female: "Mädchen",
        male: "Jungs",
        mixed: "Gemischt",
      });
    }
  });

  it("keeps teams without gender reachable", () => {
    const withMissing: FinderTeam[] = [
      ...sampleTeams,
      {
        name: "Offen",
        gender: null,
        league: "Bezirksliga",
        experienceLevels: ["league"],
      },
    ];
    const female = matchingTeamsForFinder(withMissing, {
      experience: "league",
      gender: "female",
    });
    expect(female.map((team) => team.name)).toEqual(["Damen 1", "Offen"]);
    const male = matchingTeamsForFinder(withMissing, {
      experience: "league",
      gender: "male",
    });
    expect(male.map((team) => team.name)).toEqual(["Herren 1", "Offen"]);
  });

  it("navigates Zurück through only the questions that were asked", () => {
    const afterLeague = { experience: "league" as const };
    const afterGender = { ...afterLeague, gender: "female" as const };
    expect(previousFinderAnswers(sampleTeams, afterGender)).toEqual({
      experience: "league",
      ageScope: undefined,
    });
    expect(previousFinderAnswers(sampleTeams, afterLeague)).toEqual({});

    const afterBeginner = { experience: "beginner" as const };
    const afterAge = { ...afterBeginner, ageScope: "youth" as const };
    expect(
      previousFinderAnswers(sampleTeams, { ...afterAge, gender: "male" }),
    ).toEqual(afterAge);
    expect(previousFinderAnswers(sampleTeams, afterAge)).toEqual(afterBeginner);
  });

  it("has no dead-end paths for the full sample", () => {
    const leaves = walkLeafTeams(sampleTeams);
    expect(leaves.length).toBeGreaterThan(0);
    for (const teams of leaves) {
      expect(teams.length).toBeGreaterThan(0);
    }
  });

  it("keeps fallback teams reachable without stored experienceLevels", () => {
    const legacy: FinderTeam[] = [
      { name: "Damen 1", gender: "female", league: "Oberliga", isYouth: false },
      { name: "Hobby", gender: "mixed", isYouth: false },
      { name: "Jugend Mädchen", gender: "female", isYouth: true },
    ];
    expect(availableExperienceLevels(legacy)).toEqual([
      "beginner",
      "hobby",
      "league",
    ]);
    const leaves = walkLeafTeams(legacy);
    for (const teams of leaves) {
      expect(teams.length).toBeGreaterThan(0);
    }
  });
});
