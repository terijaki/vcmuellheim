import dayjs, { type Dayjs } from "dayjs";

export type MatchDayDate = {
  date?: string | null;
};

/** Recent past Termine rows queried to include matches that finished earlier today. */
export const LIVE_LINK_PAST_MATCHES_LIMIT = 20;

function isMatchOnDay(match: MatchDayDate, day: Dayjs): boolean {
  if (!match.date || !dayjs(match.date).isValid()) return false;
  return dayjs(match.date).isSame(day, "day");
}

/**
 * True when the club has league matches today — scheduled (future range), in progress
 * (still future until a result exists), or already finished today (past range).
 */
export function clubHasMatchesToday(
  futureMatches: readonly MatchDayDate[],
  pastMatches: readonly MatchDayDate[],
  now: Dayjs = dayjs(),
): boolean {
  for (const match of futureMatches) {
    if (isMatchOnDay(match, now)) return true;
  }
  for (const match of pastMatches) {
    if (isMatchOnDay(match, now)) return true;
  }
  return false;
}

/** Whether the Live nav entry / home intro pill should be visible on a match day. */
export function shouldShowLiveLink(args: {
  isPending: boolean;
  hasClubMatchesToday: boolean;
}): boolean {
  if (args.isPending) return false;
  return args.hasClubMatchesToday;
}
