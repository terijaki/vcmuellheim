/**
 * Whether the Live nav entry / home intro pill should be visible.
 * Matches home intro: show on match days when ticker data is ready and our club
 * has live activity or scheduled league matches today.
 */
export function shouldShowLiveLink(args: {
  isPending: boolean;
  hasTickerMatchesToday: boolean;
  hasUpcomingMatchesToday: boolean;
}): boolean {
  if (args.isPending) return false;
  return args.hasTickerMatchesToday || args.hasUpcomingMatchesToday;
}
