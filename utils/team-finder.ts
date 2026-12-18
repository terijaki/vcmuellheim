import { compareTeamsByLeagueLevel } from "./team-league-order";
import { hasLeague, isYouthTeam, type TeamBandable } from "./team-bands";

export const TEAM_EXPERIENCE_IDS = ["liga", "freizeit", "youth"] as const;
export type TeamExperienceId = (typeof TEAM_EXPERIENCE_IDS)[number];

export type TeamGender = "female" | "male" | "mixed";

export type FinderTeam = TeamBandable & {
  gender?: TeamGender | string | null;
};

export const TEAM_EXPERIENCE_LABELS: Record<TeamExperienceId, string> = {
  liga: "Ich habe schon Liga gespielt",
  freizeit: "Freizeit & Hobby",
  youth: "Jugend / Einsteiger",
};

export function experienceGenderLabels(experience: TeamExperienceId): Record<TeamGender, string> {
  if (experience === "youth") {
    return {
      female: "Mädchen",
      male: "Jungs",
      mixed: "Gemischt",
    };
  }
  return {
    female: "Damen",
    male: "Herren",
    mixed: "Gemischt",
  };
}

export function teamsForExperience<T extends FinderTeam>(
  teams: readonly T[],
  experience: TeamExperienceId,
): T[] {
  return teams.filter((team) => {
    if (experience === "youth") return isYouthTeam(team);
    if (experience === "liga") return !isYouthTeam(team) && hasLeague(team);
    return !isYouthTeam(team) && !hasLeague(team);
  });
}

export function availableExperiences<T extends FinderTeam>(
  teams: readonly T[],
): TeamExperienceId[] {
  return TEAM_EXPERIENCE_IDS.filter((id) => teamsForExperience(teams, id).length > 0);
}

function normalizeGender(gender: FinderTeam["gender"]): TeamGender | null {
  if (gender === "female" || gender === "male" || gender === "mixed") return gender;
  return null;
}

/** Distinct genders present among teams that have a known gender value. */
export function distinctGenders<T extends FinderTeam>(teams: readonly T[]): TeamGender[] {
  const order: TeamGender[] = ["female", "male", "mixed"];
  const seen = new Set<TeamGender>();
  for (const team of teams) {
    const gender = normalizeGender(team.gender);
    if (gender) seen.add(gender);
  }
  return order.filter((gender) => seen.has(gender));
}

/**
 * Step-2 gender options for a bucket. Empty means skip step 2 and show matches.
 * Teams without gender stay reachable: they are included in every gender filter
 * and when step 2 is skipped.
 */
export function genderOptionsForExperience<T extends FinderTeam>(
  teams: readonly T[],
  experience: TeamExperienceId,
): TeamGender[] {
  const bucket = teamsForExperience(teams, experience);
  const genders = distinctGenders(bucket);
  return genders.length >= 2 ? genders : [];
}

export function matchingTeamsForFinder<T extends FinderTeam>(
  teams: readonly T[],
  experience: TeamExperienceId,
  gender?: TeamGender | null,
): T[] {
  const bucket = teamsForExperience(teams, experience);
  const filtered =
    gender == null
      ? bucket
      : bucket.filter((team) => {
          const teamGender = normalizeGender(team.gender);
          // Missing gender must not become a dead end.
          return teamGender == null || teamGender === gender;
        });
  return [...filtered].sort(compareTeamsByLeagueLevel);
}

export type FinderStep<T extends FinderTeam = FinderTeam> =
  | { kind: "experience"; options: TeamExperienceId[] }
  | { kind: "gender"; experience: TeamExperienceId; options: TeamGender[] }
  | {
      kind: "results";
      experience: TeamExperienceId;
      gender: TeamGender | null;
      teams: T[];
    };

/**
 * Next finder step from current selection. Zero dead ends: only offers
 * experiences/genders that have at least one reachable team.
 */
export function nextFinderStep<T extends FinderTeam>(
  teams: readonly T[],
  experience?: TeamExperienceId | null,
  gender?: TeamGender | null,
): FinderStep<T> {
  if (!experience) {
    return { kind: "experience", options: availableExperiences(teams) };
  }

  const genderOptions = genderOptionsForExperience(teams, experience);
  if (genderOptions.length > 0 && gender == null) {
    return { kind: "gender", experience, options: genderOptions };
  }

  const resolvedGender = genderOptions.length > 0 ? (gender ?? null) : null;
  return {
    kind: "results",
    experience,
    gender: resolvedGender,
    teams: matchingTeamsForFinder(teams, experience, resolvedGender),
  };
}
