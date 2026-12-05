import { filterTodaysUpcomingMatches } from "@webapp/utils/liveTodayPreview";
import { shouldShowLiveLink } from "@webapp/utils/showLiveLink";
import { useSamsMatches } from "./dataQueries";
import { useHomeLiveTickerData } from "./useHomeLiveTicker";

export function useShowLiveLink() {
  const { ourMatches, hasMatchesToday, isPending: isTickerPending } = useHomeLiveTickerData();
  const { data: matchesData, isPending: isMatchesPending } = useSamsMatches({ range: "future" });

  const liveMatchUuids = new Set(ourMatches.map((match) => match.matchUuid));
  const upcomingToday = filterTodaysUpcomingMatches(matchesData?.matches ?? [], liveMatchUuids);
  const hasUpcomingMatchesToday = upcomingToday.length > 0;
  const isPending = isTickerPending || isMatchesPending;

  const showLiveLink = shouldShowLiveLink({
    isPending,
    hasTickerMatchesToday: hasMatchesToday,
    hasUpcomingMatchesToday,
  });

  return { showLiveLink, isPending };
}
