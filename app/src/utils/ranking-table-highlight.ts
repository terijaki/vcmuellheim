export type RankingTableCmsTeam = {
  sbvvTeamId?: string | null;
  slug?: string | null;
};

export type RankingRowHighlightVariant = "cms" | "sams";

export type RankingRowHighlight = {
  variant: RankingRowHighlightVariant | null;
  teamLink: string | null;
};

export function resolveRankingRowHighlight(input: {
  teamUuid: string;
  cmsTeam?: RankingTableCmsTeam;
  ownedTeamUuids?: ReadonlySet<string>;
  linkToTeamPage?: boolean;
  currentTeamId?: string;
}): RankingRowHighlight {
  if (input.currentTeamId) {
    if (input.teamUuid === input.currentTeamId) {
      return { variant: "cms", teamLink: null };
    }
    return { variant: null, teamLink: null };
  }

  if (input.cmsTeam?.sbvvTeamId) {
    const teamLink =
      input.linkToTeamPage && input.cmsTeam.slug
        ? `/teams/${input.cmsTeam.slug}`
        : null;
    return { variant: "cms", teamLink };
  }

  if (input.ownedTeamUuids?.has(input.teamUuid)) {
    return { variant: "sams", teamLink: null };
  }

  return { variant: null, teamLink: null };
}
