import type { ExperienceLevel } from "@/lib/db/types";
import { compareTeamsByLeagueLevel } from "./team-league-order";
import { hasLeague, isYouthTeam, type TeamBandable } from "./team-bands";

export const EXPERIENCE_LEVELS = [
  "beginner",
  "hobby",
  "league",
] as const satisfies readonly ExperienceLevel[];

export type TeamGender = "female" | "male" | "mixed";
export type LeagueScope = "liga" | "freizeit";
export type AgeScope = "youth" | "adult";

export type FinderTeam = TeamBandable & {
  gender?: TeamGender | string | null;
  experienceLevels?: readonly string[] | null;
};

export type FinderAnswers = {
  experience?: ExperienceLevel | null;
  leagueScope?: LeagueScope | null;
  ageScope?: AgeScope | null;
  gender?: TeamGender | null;
};

/** Labels shown as the first Team-Finder question. */
export const EXPERIENCE_FINDER_LABELS: Record<ExperienceLevel, string> = {
  beginner: "Noch wenig oder keine Erfahrung",
  hobby: "Grundkenntnisse / Hobby",
  league: "Ich habe schon Liga gespielt",
};

/** Labels used in the admin CMS. */
export const EXPERIENCE_CMS_LABELS: Record<ExperienceLevel, string> = {
  beginner: "Einsteiger",
  hobby: "Grundkenntnisse / Hobby",
  league: "Liga-Erfahrung",
};

export const LEAGUE_SCOPE_LABELS: Record<LeagueScope, string> = {
  liga: "Ligabetrieb",
  freizeit: "Freizeit",
};

export const AGE_SCOPE_LABELS: Record<AgeScope, string> = {
  youth: "Jugend",
  adult: "Erwachsene",
};

const ADULT_GENDER_LABELS: Record<TeamGender, string> = {
  female: "Damen",
  male: "Herren",
  mixed: "Gemischt",
};

const YOUTH_GENDER_LABELS: Record<TeamGender, string> = {
  female: "Mädchen",
  male: "Jungs",
  mixed: "Gemischt",
};

function isExperienceLevel(value: string): value is ExperienceLevel {
  return value === "beginner" || value === "hobby" || value === "league";
}

/**
 * Experience levels for a team. Explicit CMS values win; otherwise fall back
 * from youth / league flags so existing DynamoDB rows stay reachable.
 * Youth wins over league, matching `resolveTeamBand`.
 */
export function getTeamExperienceLevels(team: FinderTeam): ExperienceLevel[] {
  if (team.experienceLevels && team.experienceLevels.length > 0) {
    const seen = new Set<ExperienceLevel>();
    for (const level of team.experienceLevels) {
      if (isExperienceLevel(level)) seen.add(level);
    }
    const ordered = EXPERIENCE_LEVELS.filter((level) => seen.has(level));
    if (ordered.length > 0) return ordered;
  }
  if (isYouthTeam(team)) return ["beginner"];
  if (hasLeague(team)) return ["league"];
  return ["hobby"];
}

export function teamsForExperienceLevel<T extends FinderTeam>(
  teams: readonly T[],
  experience: ExperienceLevel,
): T[] {
  return teams.filter((team) => getTeamExperienceLevels(team).includes(experience));
}

export function availableExperienceLevels<T extends FinderTeam>(
  teams: readonly T[],
): ExperienceLevel[] {
  return EXPERIENCE_LEVELS.filter((level) => teamsForExperienceLevel(teams, level).length > 0);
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

export function finderGenderLabels<T extends FinderTeam>(
  teams: readonly T[],
): Record<TeamGender, string> {
  const allYouth = teams.length > 0 && teams.every((team) => isYouthTeam(team));
  return allYouth ? YOUTH_GENDER_LABELS : ADULT_GENDER_LABELS;
}

function needsLeagueScopeSplit<T extends FinderTeam>(teams: readonly T[]): boolean {
  return teams.some((team) => hasLeague(team)) && teams.some((team) => !hasLeague(team));
}

function needsAgeScopeSplit<T extends FinderTeam>(teams: readonly T[]): boolean {
  return teams.some((team) => isYouthTeam(team)) && teams.some((team) => !isYouthTeam(team));
}

function applyLeagueScope<T extends FinderTeam>(teams: readonly T[], scope: LeagueScope): T[] {
  return teams.filter((team) => (scope === "liga" ? hasLeague(team) : !hasLeague(team)));
}

function applyAgeScope<T extends FinderTeam>(teams: readonly T[], scope: AgeScope): T[] {
  return teams.filter((team) => (scope === "youth" ? isYouthTeam(team) : !isYouthTeam(team)));
}

function applyGenderFilter<T extends FinderTeam>(
  teams: readonly T[],
  gender: TeamGender | null | undefined,
): T[] {
  if (gender == null) return [...teams];
  return teams.filter((team) => {
    const teamGender = normalizeGender(team.gender);
    // Missing gender must not become a dead end.
    return teamGender == null || teamGender === gender;
  });
}

/** Teams still matching after the answers that have been given so far. */
export function matchingTeamsForFinder<T extends FinderTeam>(
  teams: readonly T[],
  answers: FinderAnswers,
): T[] {
  if (!answers.experience) return [];
  let subset = teamsForExperienceLevel(teams, answers.experience);

  if (answers.experience === "league") {
    if (needsLeagueScopeSplit(subset) && answers.leagueScope) {
      subset = applyLeagueScope(subset, answers.leagueScope);
    }
  } else if (needsAgeScopeSplit(subset) && answers.ageScope) {
    subset = applyAgeScope(subset, answers.ageScope);
  }

  const genders = distinctGenders(subset);
  const gender = genders.length >= 2 ? answers.gender : null;
  return [...applyGenderFilter(subset, gender)].sort(compareTeamsByLeagueLevel);
}

export type FinderStep<T extends FinderTeam = FinderTeam> =
  | { kind: "experience"; options: ExperienceLevel[] }
  | { kind: "leagueScope"; options: LeagueScope[] }
  | { kind: "ageScope"; options: AgeScope[] }
  | { kind: "gender"; options: TeamGender[]; labels: Record<TeamGender, string> }
  | {
      kind: "results";
      experience: ExperienceLevel;
      gender: TeamGender | null;
      teams: T[];
    };

/**
 * Next finder step from current answers. Zero dead ends: only asks a question
 * when it splits the current matching teams into 2+ non-empty choices.
 */
export function nextFinderStep<T extends FinderTeam>(
  teams: readonly T[],
  answers: FinderAnswers = {},
): FinderStep<T> {
  if (!answers.experience) {
    return { kind: "experience", options: availableExperienceLevels(teams) };
  }

  let subset = teamsForExperienceLevel(teams, answers.experience);

  if (answers.experience === "league") {
    if (needsLeagueScopeSplit(subset)) {
      if (!answers.leagueScope) {
        return { kind: "leagueScope", options: ["liga", "freizeit"] };
      }
      subset = applyLeagueScope(subset, answers.leagueScope);
    }
  } else if (needsAgeScopeSplit(subset)) {
    if (!answers.ageScope) {
      return { kind: "ageScope", options: ["youth", "adult"] };
    }
    subset = applyAgeScope(subset, answers.ageScope);
  }

  const genderOptions = distinctGenders(subset);
  if (genderOptions.length >= 2 && answers.gender == null) {
    return { kind: "gender", options: genderOptions, labels: finderGenderLabels(subset) };
  }

  const resolvedGender = genderOptions.length >= 2 ? (answers.gender ?? null) : null;
  return {
    kind: "results",
    experience: answers.experience,
    gender: resolvedGender,
    teams: matchingTeamsForFinder(teams, { ...answers, gender: resolvedGender }),
  };
}

/** Pop the last question that was actually asked. */
export function previousFinderAnswers<T extends FinderTeam>(
  teams: readonly T[],
  answers: FinderAnswers,
): FinderAnswers {
  if (answers.gender != null) {
    return {
      experience: answers.experience,
      leagueScope: answers.leagueScope,
      ageScope: answers.ageScope,
    };
  }

  if (!answers.experience) return {};

  const afterExperience = nextFinderStep(teams, { experience: answers.experience });
  if (afterExperience.kind === "leagueScope" && answers.leagueScope) {
    return { experience: answers.experience };
  }
  if (afterExperience.kind === "ageScope" && answers.ageScope) {
    return { experience: answers.experience };
  }

  return {};
}
