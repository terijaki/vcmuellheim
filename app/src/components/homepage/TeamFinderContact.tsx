import {
  Box,
  Button,
  Card,
  Flex,
  Group,
  Stack,
  Text,
  Title,
} from "@mantine/core";
import {
  buildTeamContactMailto,
  resolveTeamContactEmails,
} from "@utils/team-contact-mailto";
import {
  AGE_SCOPE_LABELS,
  EXPERIENCE_FINDER_LABELS,
  nextFinderStep,
  previousFinderAnswers,
  type AgeScope,
  type FinderAnswers,
  type TeamGender,
} from "@utils/team-finder";
import { formatTrainingSlots } from "@utils/team-training-format";
import { ButtonLink } from "@webapp/components/CustomLink";
import { useLocations } from "@webapp/hooks/dataQueries";
import type { PublicMember } from "@webapp/server/functions/members";
import { useMemo, useState, type RefObject } from "react";
import type { Team } from "@/lib/db/types";

export default function TeamFinderContact({
  teams,
  members,
  finderOpen,
  onOpenFinder,
  contactSectionRef,
}: {
  teams: Team[];
  members: readonly PublicMember[];
  finderOpen: boolean;
  onOpenFinder: () => void;
  contactSectionRef: RefObject<HTMLDivElement | null>;
}) {
  const { data: locations } = useLocations();
  const [answers, setAnswers] = useState<FinderAnswers>({});

  const step = useMemo(() => nextFinderStep(teams, answers), [teams, answers]);

  const openFinder = () => {
    setAnswers({});
    onOpenFinder();
  };

  const goBack = () => {
    setAnswers((current) => previousFinderAnswers(teams, current));
  };

  return (
    <Box
      ref={contactSectionRef}
      id="team-kontakt"
      tabIndex={-1}
      mt="xl"
      style={{ outline: "none", scrollMarginTop: 96 }}
    >
      {!finderOpen && (
        <Card
          withBorder
          shadow="xs"
          radius="md"
          bg="white"
          p={{ base: "md", sm: "lg" }}
        >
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
                In zwei Schritten das passende Angebot finden und direkt
                kontaktieren.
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

      {finderOpen && (
        <Card
          withBorder
          shadow="xs"
          radius="md"
          bg="white"
          p={{ base: "md", sm: "lg" }}
        >
          <Stack gap="md">
            <Title order={3} c="blumine">
              Team-Finder
            </Title>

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
                      onClick={() =>
                        setAnswers({
                          experience: option,
                          ageScope: null,
                          gender: null,
                        })
                      }
                    >
                      {EXPERIENCE_FINDER_LABELS[option]}
                    </Button>
                  ))}
                </Group>
              </Stack>
            )}

            {step.kind === "ageScope" && (
              <FinderQuestion
                title="Jugend oder Erwachsene?"
                onBack={goBack}
                options={step.options.map((option) => ({
                  value: option,
                  label: AGE_SCOPE_LABELS[option],
                }))}
                onSelect={(value) =>
                  setAnswers((current) => ({
                    ...current,
                    ageScope: value as AgeScope,
                    gender: null,
                  }))
                }
              />
            )}

            {step.kind === "gender" && (
              <FinderQuestion
                title="Welches Angebot suchst du?"
                onBack={goBack}
                options={step.options.map((option) => ({
                  value: option,
                  label: step.labels[option],
                }))}
                onSelect={(value) =>
                  setAnswers((current) => ({
                    ...current,
                    gender: value as TeamGender,
                  }))
                }
              />
            )}

            {step.kind === "results" && (
              <Stack gap="sm">
                <Button
                  variant="subtle"
                  color="blumine"
                  size="compact-sm"
                  w="fit-content"
                  onClick={goBack}
                >
                  ← Zurück
                </Button>
                <Text fw={600}>Passende Mannschaften</Text>
                {step.teams.length === 0 ? (
                  <Text size="sm" c="dimmed">
                    Keine Mannschaft gefunden — bitte eine andere Auswahl
                    treffen.
                  </Text>
                ) : (
                  <Stack gap="xs">
                    {step.teams.map((team) => {
                      const meta = [team.league, team.ageGroup]
                        .filter(Boolean)
                        .join(" · ");
                      const slots = formatTrainingSlots(
                        team.trainingSchedules,
                        locations?.items,
                        {
                          compact: true,
                        },
                      );
                      const recipients = resolveTeamContactEmails(
                        team,
                        members,
                      );
                      const mailtoHref = buildTeamContactMailto({
                        teamName: team.name,
                        recipients,
                        experience: step.experience,
                      });
                      return (
                        <Card
                          key={team.id}
                          withBorder
                          shadow="xs"
                          radius="md"
                          bg="white"
                          p="sm"
                        >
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
                            {team.description && (
                              <Text size="sm">{team.description}</Text>
                            )}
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

function FinderQuestion({
  title,
  options,
  onBack,
  onSelect,
}: {
  title: string;
  options: Array<{ value: string; label: string }>;
  onBack: () => void;
  onSelect: (value: string) => void;
}) {
  return (
    <Stack gap="sm">
      <Button
        variant="subtle"
        color="blumine"
        size="compact-sm"
        w="fit-content"
        onClick={onBack}
      >
        ← Zurück
      </Button>
      <Text fw={600}>{title}</Text>
      <Group gap="xs">
        {options.map((option) => (
          <Button
            key={option.value}
            variant="outline"
            color="blumine"
            aria-pressed={false}
            onClick={() => onSelect(option.value)}
          >
            {option.label}
          </Button>
        ))}
      </Group>
    </Stack>
  );
}
