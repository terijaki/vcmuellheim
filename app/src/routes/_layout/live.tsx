import { Card, Stack, Text, Title } from "@mantine/core";
import { createFileRoute } from "@tanstack/react-router";
import { getOwnedSamsTeamUuids } from "@/utils/sams";
import CenteredLoader from "@webapp/components/CenteredLoader";
import HomeLiveTicker from "@webapp/components/homepage/HomeLiveTicker";
import PageWithHeading from "@webapp/components/layout/PageWithHeading";
import Matches from "@webapp/components/Matches";
import { useSamsMatches } from "@webapp/hooks/dataQueries";
import { useHomeLiveTickerData } from "@webapp/hooks/useHomeLiveTicker";
import {
  getCurrentTermineFn,
  getSamsTickerFn,
  listSamsTeamsFn,
} from "@webapp/server/functions/sams";
import { buildSamsMatchesHookOptions } from "@webapp/utils/sams-ssr";
import { filterTodaysUpcomingMatches } from "@webapp/utils/liveTodayPreview";
import { buildRouteHead } from "@webapp/utils/seo";

export const Route = createFileRoute("/_layout/live")({
  loader: async () => {
    const [tickerResult, teamsResult, termineResult] = await Promise.allSettled(
      [
        getSamsTickerFn(),
        listSamsTeamsFn(),
        getCurrentTermineFn({ data: { range: "future" } }),
      ],
    );

    const ticker =
      tickerResult.status === "fulfilled" ? tickerResult.value : undefined;
    const samsTeams =
      teamsResult.status === "fulfilled" ? teamsResult.value : undefined;
    const termine =
      termineResult.status === "fulfilled" ? termineResult.value : null;
    const cached =
      termine && termine.matches.length > 0
        ? { matches: termine.matches, timestamp: termine.timestamp }
        : null;
    const matchesQueryOptions = buildSamsMatchesHookOptions(
      { range: "future" },
      cached,
    );

    return { ticker, samsTeams, matchesQueryOptions };
  },
  head: () =>
    buildRouteHead({
      title: "Live",
      description:
        "Live-Ergebnisse und heutige Spielstände der VC Müllheim Mannschaften im Hallenvolleyball.",
      path: "/live",
    }),
  component: LivePage,
});

function LivePage() {
  const { ticker, samsTeams, matchesQueryOptions } = Route.useLoaderData();
  const {
    ourMatches,
    hasMatchesToday,
    hasOpenMatches,
    isPending,
    samsTeams: samsTeamsData,
  } = useHomeLiveTickerData({
    initialTicker: ticker,
    initialSamsTeams: samsTeams,
  });
  const { data: matchesData } = useSamsMatches({
    ...(matchesQueryOptions ?? { range: "future" }),
    initialData: matchesQueryOptions?.initialData,
    initialDataUpdatedAt: matchesQueryOptions?.initialDataUpdatedAt,
  });

  const liveMatchUuids = new Set(ourMatches.map((match) => match.matchUuid));
  const upcomingToday = filterTodaysUpcomingMatches(
    matchesData?.matches ?? [],
    liveMatchUuids,
  );
  const ownedTeamUuids = [
    ...getOwnedSamsTeamUuids(samsTeamsData?.teams ?? samsTeams?.teams ?? []),
  ];
  const hasUpcomingToday = upcomingToday.length > 0;

  const subtitle = isPending
    ? "Lade aktuelle Spiele…"
    : hasOpenMatches
      ? "Unsere Mannschaften spielen gerade!"
      : hasUpcomingToday
        ? "Unsere Mannschaften spielen heute!"
        : hasMatchesToday
          ? "Unsere Mannschaften haben heute gespielt!"
          : undefined;

  return (
    <PageWithHeading title="Live" subtitle={subtitle}>
      <Stack gap="xl">
        {isPending ? (
          <CenteredLoader text="Lade Live-Ergebnisse…" />
        ) : !hasMatchesToday ? (
          <Card>
            <Stack gap="xs" align="center" py="xl">
              <Text ta="center" fw={500}>
                Aktuell keine Live-Spiele
              </Text>
              <Text ta="center" c="dimmed" size="sm">
                Der Live-Ticker bzw. die Ergebnisse werden hier angezeigt,
                sobald das Spiel angefangen hat.
              </Text>
            </Stack>
          </Card>
        ) : (
          <HomeLiveTicker matches={ourMatches} embedded />
        )}

        {hasUpcomingToday && (
          <Card>
            <Title order={2} c="blumine" mb="sm">
              Heute anstehend
            </Title>
            <Matches
              matches={upcomingToday}
              type="future"
              ownedTeamUuids={ownedTeamUuids}
            />
          </Card>
        )}
      </Stack>
    </PageWithHeading>
  );
}
