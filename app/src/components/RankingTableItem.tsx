import { Group, TableTd, TableTr, Text } from "@mantine/core";
import { useNavigate } from "@tanstack/react-router";
import type { ReactNode } from "react";
import type { RankingResponse } from "@/lambda/sams/types";
import type { RankingRowHighlightVariant } from "@webapp/utils/ranking-table-highlight";

type RankingTableItem = {
  team: NonNullable<RankingResponse["teams"]>[number];
  highlightVariant?: RankingRowHighlightVariant | null;
  teamLink?: string | null;
  clubLogo: ReactNode;
};

export default function RankingTableItem({
  team,
  highlightVariant,
  teamLink,
  clubLogo,
}: RankingTableItem) {
  const navigate = useNavigate();
  const isHighlighted =
    highlightVariant !== null && highlightVariant !== undefined;

  return (
    <TableTr
      data-team-uuid={team.uuid}
      data-team-name={team.teamName}
      bg={
        highlightVariant === "cms"
          ? "onyx"
          : highlightVariant === "sams"
            ? "blumine"
            : undefined
      }
      c={isHighlighted ? "white" : undefined}
      style={{ cursor: teamLink ? "pointer" : undefined }}
      onClick={() => {
        if (teamLink) navigate({ to: teamLink });
      }}
    >
      <TableTd ta="center">{team.rank}</TableTd>
      <TableTd>
        <Group wrap="nowrap" gap={4}>
          {clubLogo}
          <Text lineClamp={1}>{team.teamName}</Text>
        </Group>
      </TableTd>
      <TableTd ta="center">
        <Text size="sm">
          {team.wins}/{team.matchesPlayed}
        </Text>
      </TableTd>
      <TableTd ta="center" visibleFrom="sm">
        <Text size="sm">
          {team.setWins}:{team.setLosses}
        </Text>
      </TableTd>
      <TableTd ta="center">
        <Text size="sm">{team.points}</Text>
      </TableTd>
    </TableTr>
  );
}
