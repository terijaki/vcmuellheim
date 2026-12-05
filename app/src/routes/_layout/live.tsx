import { Card, Stack, Text, Title } from "@mantine/core";
import { createFileRoute } from "@tanstack/react-router";
import { getOwnedSamsTeamUuids } from "@/utils/sams";
import CenteredLoader from "@webapp/components/CenteredLoader";
import HomeLiveTicker from "@webapp/components/homepage/HomeLiveTicker";
import PageWithHeading from "@webapp/components/layout/PageWithHeading";
import Matches from "@webapp/components/Matches";
import { useSamsMatches, useSamsTeams } from "@webapp/hooks/dataQueries";
import { useHomeLiveTickerData } from "@webapp/hooks/useHomeLiveTicker";
import { filterTodaysUpcomingMatches } from "@webapp/utils/liveTodayPreview";

export const Route = createFileRoute("/_layout/live")({
  component: LivePage,
});

function LivePage() {
  const { ourMatches, hasMatchesToday, hasOpenMatches, isPending } = useHomeLiveTickerData();
  const { data: samsTeamsData } = useSamsTeams();
  const { data: matchesData } = useSamsMatches({ range: "future" });

  const liveMatchUuids = new Set(ourMatches.map((match) => match.matchUuid));
  const upcomingToday = filterTodaysUpcomingMatches(matchesData?.matches ?? [], liveMatchUuids);
  const ownedTeamUuids = [...getOwnedSamsTeamUuids(samsTeamsData?.teams ?? [])];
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
                Der Live-Ticker bzw. die Ergebnisse werden hier angezeigt, sobald das Spiel
                angefangen hat.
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
            <Matches matches={upcomingToday} type="future" ownedTeamUuids={ownedTeamUuids} />
          </Card>
        )}
      </Stack>
    </PageWithHeading>
  );
}
