import { Box, Group, Stack, Text, Title, UnstyledButton } from "@mantine/core";
import { bandFilterOptions, groupTeamsByBand, type TeamBandFilter } from "@utils/team-bands";
import type { TeamExperienceId } from "@utils/team-finder";
import { useRef, useState } from "react";
import type { Team } from "@/lib/db/types";
import type { useMembers } from "../../hooks/dataQueries";
import TeamBandRow from "./TeamBandRow";
import TeamFinderContact from "./TeamFinderContact";

export default function HomeTeamGrid({
  teams,
  initialMembers,
}: {
  teams: Team[];
  initialMembers?: Awaited<ReturnType<typeof useMembers>>["data"];
}) {
  const [bandFilter, setBandFilter] = useState<TeamBandFilter>("all");
  const [contactMode, setContactMode] = useState<"banner" | "finder" | "contact">("banner");
  const [selectedTeamId, setSelectedTeamId] = useState<string | null>(null);
  const [experienceFromFinder, setExperienceFromFinder] = useState<TeamExperienceId | null>(null);
  const contactSectionRef = useRef<HTMLDivElement>(null);

  const bands = groupTeamsByBand(teams);
  const filterOptions = bandFilterOptions(bands);

  const focusContact = () => {
    requestAnimationFrame(() => {
      contactSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      contactSectionRef.current?.focus({ preventScroll: true });
    });
  };

  const openContactForTeam = (teamId: string, experience?: TeamExperienceId | null) => {
    setSelectedTeamId(teamId);
    setExperienceFromFinder(experience ?? null);
    setContactMode("contact");
    focusContact();
  };

  return (
    <Stack gap="lg">
      <Group gap="xs" justify="center" role="group" aria-label="Mannschaften filtern">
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
                background: pressed ? "var(--mantine-color-blumine-6)" : "white",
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
                mb="xs"
                style={{ borderBottom: "2px solid var(--mantine-color-blumine-6)" }}
              >
                <Stack gap={2}>
                  <Title order={3} c="blumine" m={0}>
                    {band.label}
                  </Title>
                  <Text size="sm" c="dimmed">
                    {band.subtitle}
                  </Text>
                </Stack>
                <Text size="sm" c="dimmed" fw={600}>
                  {band.teams.length} {band.teams.length === 1 ? "Mannschaft" : "Mannschaften"}
                </Text>
              </Group>

              <Stack gap={0}>
                {band.teams.map((team) => (
                  <TeamBandRow
                    key={team.id}
                    team={team}
                    onContact={(teamId) => openContactForTeam(teamId)}
                  />
                ))}
              </Stack>
            </Box>
          );
        })}
      </Stack>

      <TeamFinderContact
        teams={teams}
        initialMembers={initialMembers}
        selectedTeamId={selectedTeamId}
        mode={contactMode}
        onModeChange={(mode) => {
          setContactMode(mode);
          if (mode === "banner") {
            setSelectedTeamId(null);
            setExperienceFromFinder(null);
          }
        }}
        onSelectTeam={openContactForTeam}
        experienceFromFinder={experienceFromFinder}
        contactSectionRef={contactSectionRef}
      />
    </Stack>
  );
}
