import {
  clubHasMatchesToday,
  LIVE_LINK_PAST_MATCHES_LIMIT,
  shouldShowLiveLink,
} from "@webapp/utils/showLiveLink";
import { useSamsMatches } from "./dataQueries";

/** Match-day visibility from Termine read models only (no live-ticker polling). */
export function useShowLiveLink() {
  const { data: futureData, isPending: isFuturePending } = useSamsMatches({
    range: "future",
  });
  const { data: pastData, isPending: isPastPending } = useSamsMatches({
    range: "past",
    limit: LIVE_LINK_PAST_MATCHES_LIMIT,
  });

  const hasClubMatchesToday = clubHasMatchesToday(
    futureData?.matches ?? [],
    pastData?.matches ?? [],
  );
  const isPending = isFuturePending || isPastPending;

  const showLiveLink = shouldShowLiveLink({ isPending, hasClubMatchesToday });

  return { showLiveLink, isPending };
}
