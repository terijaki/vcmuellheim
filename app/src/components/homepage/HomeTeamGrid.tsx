import { Box, Group, Stack, Text, Title, UnstyledButton } from "@mantine/core";
import {
  bandFilterOptions,
  groupTeamsByBand,
  type TeamBandFilter,
} from "@utils/team-bands";
import { useMembers } from "@webapp/hooks/dataQueries";
import { useRef, useState } from "react";
import type { Team } from "@/lib/db/types";
import TeamBandRow from "./TeamBandRow";
import TeamFinderContact from "./TeamFinderContact";

export default function HomeTeamGrid({
  teams,
  initialMembers,
  pictureSeed,
}: {
  teams: Team[];
  initialMembers?: Awaited<ReturnType<typeof useMembers>>["data"];
  /** Europe/Berlin calendar day — shared by SSR HTML and client hydration. */
  pictureSeed?: string;
}) {
  const [bandFilter, setBandFilter] = useState<TeamBandFilter>("all");
  const [finderOpen, setFinderOpen] = useState(false);
  const contactSectionRef = useRef<HTMLDivElement>(null);

  const { data: membersData } = useMembers(
    initialMembers ? { initialData: initialMembers } : undefined,
  );
  const members = membersData?.items ?? [];

  const bands = groupTeamsByBand(teams);
  const filterOptions = bandFilterOptions(bands);

  return (
    <Stack gap="lg">
      <Group
        gap="xs"
        justify="center"
        role="group"
        aria-label="Mannschaften filtern"
      >
        {filterOptions.map((option) => {
          const pressed = bandFilter === option.value;
          return (
            <UnstyledButton
              key={option.value}
              onClick={() => setBandFilter(option.value)}
              aria-pressed={pressed}
              px="md"
              py={6}
              style={{
                borderRadius: 999,
                border: pressed
                  ? "1px solid var(--mantine-color-blumine-6)"
                  : "1px solid var(--mantine-color-gray-3)",
                background: pressed
                  ? "var(--mantine-color-blumine-6)"
                  : "white",
                color: pressed ? "white" : "var(--mantine-color-blumine-7)",
                fontWeight: 600,
                fontSize: "var(--mantine-font-size-sm)",
              }}
            >
              {option.label}
            </UnstyledButton>
          );
        })}
      </Group>

      <Stack gap="xl">
        {bands.map((band) => {
          const isVisible = bandFilter === "all" || bandFilter === band.id;
          return (
            <Box
              key={band.id}
              // Keep every team link in the DOM for SEO; only hide visually when filtered.
              hidden={!isVisible}
              aria-hidden={!isVisible}
            >
              <Group
                justify="space-between"
                align="flex-end"
                pb="xs"
                mb="sm"
                style={{
                  borderBottom: "1px solid var(--mantine-color-gray-3)",
                }}
              >
                <Stack gap={2}>
                  <Title order={3} c="blumine" m={0}>
                    {band.label}
                  </Title>
                  <Text size="sm" c="dimmed" visibleFrom="sm">
                    {band.subtitle}
                  </Text>
                </Stack>
                <Text size="sm" c="dimmed" fw={600}>
                  {band.teams.length}{" "}
                  {band.teams.length === 1 ? "Mannschaft" : "Mannschaften"}
                </Text>
              </Group>

              <Stack gap="xs">
                {band.teams.map((team) => (
                  <TeamBandRow
                    key={team.id}
                    team={team}
                    members={members}
                    pictureSeed={pictureSeed}
                  />
                ))}
              </Stack>
            </Box>
          );
        })}
      </Stack>

      <TeamFinderContact
        teams={teams}
        members={members}
        finderOpen={finderOpen}
        onOpenFinder={() => setFinderOpen(true)}
        contactSectionRef={contactSectionRef}
      />
    </Stack>
  );
}
