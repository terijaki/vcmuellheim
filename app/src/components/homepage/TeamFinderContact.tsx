import { Box, Button, Card, Flex, Group, Stack, Text, Title } from "@mantine/core";
import { buildTeamContactMailto, resolveTeamContactEmails } from "@utils/team-contact-mailto";
import {
  experienceGenderLabels,
  nextFinderStep,
  TEAM_EXPERIENCE_LABELS,
  type TeamExperienceId,
  type TeamGender,
} from "@utils/team-finder";
import { formatTrainingSlots } from "@utils/team-training-format";
import { ButtonLink } from "@webapp/components/CustomLink";
import { useLocations } from "@webapp/hooks/dataQueries";
import type { PublicMember } from "@webapp/server/functions/members";
import { useMemo, useState, type RefObject } from "react";
import type { Team } from "@/lib/db/types";

type FinderMode = "banner" | "finder";

export default function TeamFinderContact({
  teams,
  members,
  mode,
  onModeChange,
  contactSectionRef,
}: {
  teams: Team[];
  members: readonly PublicMember[];
  mode: FinderMode;
  onModeChange: (mode: FinderMode) => void;
  contactSectionRef: RefObject<HTMLDivElement | null>;
}) {
  const { data: locations } = useLocations();
  const [experience, setExperience] = useState<TeamExperienceId | null>(null);
  const [gender, setGender] = useState<TeamGender | null>(null);

  const step = useMemo(
    () => nextFinderStep(teams, experience, gender),
    [teams, experience, gender],
  );

  const clearFinderAnswers = () => {
    setExperience(null);
    setGender(null);
  };

  const openFinder = () => {
    clearFinderAnswers();
    onModeChange("finder");
  };

  const goToBanner = () => {
    clearFinderAnswers();
    onModeChange("banner");
  };

  return (
    <Box
      ref={contactSectionRef}
      id="team-kontakt"
      tabIndex={-1}
      mt="xl"
      style={{ outline: "none", scrollMarginTop: 96 }}
    >
      {mode === "banner" && (
        <Card withBorder shadow="xs" radius="md" bg="white" p={{ base: "md", sm: "lg" }}>
          <Flex
            direction={{ base: "column", sm: "row" }}
            align={{ base: "stretch", sm: "center" }}
            justify="space-between"
            gap="md"
          >
            <Stack gap={4} style={{ flex: 1, minWidth: 0 }}>
              <Text fw={700} c="blumine">
                Unsicher, welches Team passt?
              </Text>
              <Text size="sm" c="dimmed">
                In zwei Schritten das passende Angebot finden und direkt kontaktieren.
              </Text>
            </Stack>
            <Button
              variant="filled"
              color="blumine"
              onClick={openFinder}
              w={{ base: "100%", sm: "auto" }}
            >
              Team finden & Kontakt ›
            </Button>
          </Flex>
        </Card>
      )}

      {mode === "finder" && (
        <Card withBorder shadow="xs" radius="md" bg="white" p={{ base: "md", sm: "lg" }}>
          <Stack gap="md">
            <Group justify="space-between" align="flex-start" wrap="nowrap">
              <Stack gap={4} style={{ minWidth: 0, flex: 1 }}>
                <Title order={3} c="blumine">
                  Team-Finder
                </Title>
                <Text size="sm" c="dimmed">
                  Antworten basieren auf den aktuell eingetragenen Mannschaften.
                </Text>
              </Stack>
              <Button
                variant="subtle"
                color="blumine"
                size="compact-sm"
                onClick={goToBanner}
                style={{ flexShrink: 0 }}
              >
                Schließen
              </Button>
            </Group>

            {step.kind === "experience" && (
              <Stack gap="sm">
                <Text fw={600}>Wie viel Erfahrung hast du?</Text>
                <Group gap="xs">
                  {step.options.map((option) => (
                    <Button
                      key={option}
                      variant="outline"
                      color="blumine"
                      aria-pressed={false}
                      onClick={() => {
                        setExperience(option);
                        setGender(null);
                      }}
                    >
                      {TEAM_EXPERIENCE_LABELS[option]}
                    </Button>
                  ))}
                </Group>
              </Stack>
            )}

            {step.kind === "gender" && (
              <Stack gap="sm">
                <Button
                  variant="subtle"
                  color="blumine"
                  size="compact-sm"
                  w="fit-content"
                  onClick={() => {
                    setExperience(null);
                    setGender(null);
                  }}
                >
                  ← Zurück
                </Button>
                <Text fw={600}>Welches Angebot suchst du?</Text>
                <Group gap="xs">
                  {step.options.map((option) => (
                    <Button
                      key={option}
                      variant="outline"
                      color="blumine"
                      aria-pressed={false}
                      onClick={() => setGender(option)}
                    >
                      {experienceGenderLabels(step.experience)[option]}
                    </Button>
                  ))}
                </Group>
              </Stack>
            )}

            {step.kind === "results" && (
              <Stack gap="sm">
                <Button
                  variant="subtle"
                  color="blumine"
                  size="compact-sm"
                  w="fit-content"
                  onClick={() => {
                    if (step.gender != null) {
                      setGender(null);
                    } else {
                      setExperience(null);
                      setGender(null);
                    }
                  }}
                >
                  ← Zurück
                </Button>
                <Text fw={600}>Passende Mannschaften</Text>
                {step.teams.length === 0 ? (
                  <Text size="sm" c="dimmed">
                    Keine Mannschaft gefunden — bitte eine andere Auswahl treffen.
                  </Text>
                ) : (
                  <Stack gap="xs">
                    {step.teams.map((team) => {
                      const meta = [team.league, team.ageGroup].filter(Boolean).join(" · ");
                      const slots = formatTrainingSlots(team.trainingSchedules, locations?.items, {
                        compact: true,
                      });
                      const recipients = resolveTeamContactEmails(team, members);
                      const mailtoHref = buildTeamContactMailto({
                        teamName: team.name,
                        recipients,
                        experience: step.experience,
                      });
                      return (
                        <Card key={team.id} withBorder shadow="xs" radius="md" bg="white" p="sm">
                          <Stack gap={4}>
                            <Text fw={700} c="blumine">
                              {team.name}
                            </Text>
                            {meta && (
                              <Text size="sm" c="dimmed">
                                {meta}
                              </Text>
                            )}
                            {slots.map((slot, idx) => (
                              <Text key={`${idx}-${slot}`} size="sm">
                                {slot}
                              </Text>
                            ))}
                            {team.description && <Text size="sm">{team.description}</Text>}
                            <Group gap="xs" mt={4}>
                              <Button
                                component="a"
                                href={mailtoHref}
                                variant="filled"
                                color="blumine"
                                size="compact-sm"
                              >
                                Kontakt aufnehmen
                              </Button>
                              <ButtonLink
                                to="/teams/$slug"
                                params={{ slug: team.slug }}
                                variant="outline"
                                color="blumine"
                                size="compact-sm"
                              >
                                Zur Mannschaft
                              </ButtonLink>
                            </Group>
                          </Stack>
                        </Card>
                      );
                    })}
                  </Stack>
                )}
              </Stack>
            )}
          </Stack>
        </Card>
      )}
    </Box>
  );
}
