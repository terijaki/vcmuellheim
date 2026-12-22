/** Whether a CMS team has a SAMS / SBVV team id configured. */
export function teamHasSamsId(team: { sbvvTeamId?: string | null }): boolean {
  return Boolean(team.sbvvTeamId?.trim());
}

/**
 * Match-schedule UI is only relevant when a SAMS id is configured.
 * Teams without a SAMS id must not show the empty "Keine Spieltermine gefunden" card.
 */
export function shouldRenderTeamMatchSection(team: {
  sbvvTeamId?: string | null;
}): boolean {
  return teamHasSamsId(team);
}
