import {
  Card,
  Group,
  Loader,
  Stack,
  Table,
  TableTbody,
  TableTh,
  TableThead,
  TableTr,
  Text,
} from "@mantine/core";
import { useQuery } from "@tanstack/react-query";
import { samsRankingQuery } from "@webapp/hooks/dataQueries";
import dayjs from "dayjs";
import type { RankingResponse } from "@/lambda/sams/types";
import type { Team } from "@/lib/db/types";
import { isPrimarySamsClubRankingTeamName } from "@/utils/sams";
import { resolveRankingRowHighlight } from "@webapp/utils/ranking-table-highlight";
import CardTitle from "./CardTitle";
import ClubLogo from "./ClubLogo";
import RankingTableItem from "./RankingTableItem";

type RankingTable = {
  leagueUuid: string;
  initialData?: RankingResponse;
  linkToTeamPage?: boolean;
  clubsTeams?: Team[];
  ownedTeamUuids?: readonly string[];
  currentTeamId?: string; // When set, only highlight this specific team and disable links
};

export default function RankingTable(props: RankingTable) {
  const initialDataUpdatedAt = props.initialData?.timestamp
    ? new Date(props.initialData.timestamp).getTime()
    : undefined;
  const {
    data: ranking,
    isFetching,
    isLoading,
    isError,
  } = useQuery(
    samsRankingQuery(props.leagueUuid, {
      initialData: props.initialData,
      initialDataUpdatedAt,
    }),
  );

  if (isError && !ranking) {
    return (
      <Card>
        <CardTitle>Fehler beim Laden der Tabelle</CardTitle>
        <Text size="sm" c="dimmed">
          Die Tabelle konnte derzeit nicht geladen werden.
        </Text>
      </Card>
    );
  }

  const ownedTeamUuidSet = props.ownedTeamUuids
    ? new Set(props.ownedTeamUuids)
    : undefined;

  if (isLoading || !ranking) {
    return (
      <Card>
        <Stack align="center" py="xl" gap="xs">
          <Loader size="sm" />
          <Text c="dimmed" size="sm">
            Lade Tabelle...
          </Text>
        </Stack>
      </Card>
    );
  }

  return (
    <Card>
      <Group gap={4} justify="space-between" align="flex-start">
        {ranking.leagueName && <CardTitle>{ranking.leagueName}</CardTitle>}
        <Loader size="xs" type="oval" opacity={isFetching ? 1 : 0} />
      </Group>
      <Group c="dimmed" justify="space-between">
        {ranking.seasonName && (
          <Text size="xs">Saison {ranking.seasonName}</Text>
        )}
        {ranking.timestamp && (
          <Text size="xs">
            <LastUpdate date={ranking.timestamp} />
          </Text>
        )}
      </Group>
      <Table
        striped
        highlightOnHover
        withRowBorders={false}
        horizontalSpacing="xs"
        verticalSpacing={0}
      >
        <TableThead>
          <TableTr>
            <TableTh ta="center">
              <Text fw="bold" hiddenFrom="sm">
                Nr
              </Text>
              <Text fw="bold" visibleFrom="sm">
                Platz
              </Text>
            </TableTh>
            <TableTh>
              <Text fw="bold">Mannschaft</Text>
            </TableTh>
            <TableTh ta="center">
              <Text fw="bold">Siege</Text>
            </TableTh>
            <TableTh ta="center" visibleFrom="sm">
              <Text fw="bold">Sätze</Text>
            </TableTh>
            <TableTh ta="center">
              <Text fw="bold" hiddenFrom="sm">
                Pkt
              </Text>
              <Text fw="bold" visibleFrom="sm">
                Punkte
              </Text>
            </TableTh>
          </TableTr>
        </TableThead>
        <TableTbody>
          {ranking.teams?.map((team) => {
            const cmsTeam = props.clubsTeams?.find(
              (t) => t.sbvvTeamId === team.uuid,
            );
            const { variant: highlightVariant, teamLink } =
              resolveRankingRowHighlight({
                teamUuid: team.uuid,
                cmsTeam,
                ownedTeamUuids: ownedTeamUuidSet,
                linkToTeamPage: props.linkToTeamPage,
                currentTeamId: props.currentTeamId,
              });
            const invertLogoOnHighlight =
              highlightVariant === "cms" &&
              Boolean(cmsTeam) &&
              isPrimarySamsClubRankingTeamName(team.teamName);

            return (
              <RankingTableItem
                key={team.uuid}
                team={team}
                highlightVariant={highlightVariant}
                teamLink={teamLink}
                clubLogo={
                  <ClubLogo
                    logoUrl={team.logoUrl}
                    label={team.teamName ?? undefined}
                    light={invertLogoOnHighlight}
                    onDarkBackground={highlightVariant !== null}
                  />
                }
              />
            );
          })}
        </TableTbody>
      </Table>
    </Card>
  );
}

function LastUpdate({ date }: { date: string }) {
  const dateInput = dayjs(date);
  const dateDisplay = dateInput.format("DD.MM.YY");
  const dateTimeDisplay = dateInput.format("HH:mm");

  return (
    <>
      Stand <time dateTime={date.toString()}>{dateDisplay}</time>{" "}
      {dateTimeDisplay} Uhr
    </>
  );
}
