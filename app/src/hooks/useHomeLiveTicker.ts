import { getOwnedSamsTeamNames, getOwnedSamsTeamUuids } from "@/utils/sams";
import type { getSamsTickerFn, listSamsTeamsFn } from "../server/functions/sams";
import { toLiveTickerDisplayMatches } from "../utils/liveTicker";
import { sortLiveTickerMatches } from "../utils/liveTickerSort";
import { useLiveTicker, useSamsTeams } from "./dataQueries";

export function useHomeLiveTickerData(options?: {
  initialTicker?: Awaited<ReturnType<typeof getSamsTickerFn>>;
  initialSamsTeams?: Awaited<ReturnType<typeof listSamsTeamsFn>>;
}) {
  const { data: tickerData, isPending: isTickerPending } = useLiveTicker({
    initialData: options?.initialTicker,
  });
  const { data: samsTeamsData, isPending: isTeamsPending } = useSamsTeams({
    initialData: options?.initialSamsTeams,
  });
  const liveMatches = tickerData?.liveMatches ?? [];
  const teams = samsTeamsData?.teams ?? [];

  const ourTeamUuids = getOwnedSamsTeamUuids(teams);
  const ourTeamNames = getOwnedSamsTeamNames(teams);

  const ourMatches = sortLiveTickerMatches(
    toLiveTickerDisplayMatches({ liveMatches, ourTeamUuids, ourTeamNames }),
  );
  const hasMatchesToday = ourMatches.length > 0;
  const hasOpenMatches = ourMatches.some((match) => !match.isFinished);

  return {
    ourMatches,
    hasMatchesToday,
    hasOpenMatches,
    isPending: isTickerPending || isTeamsPending,
    samsTeams: samsTeamsData,
  };
}
