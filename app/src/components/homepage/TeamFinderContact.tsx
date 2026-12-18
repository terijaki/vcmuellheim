import {
  Anchor,
  Box,
  Button,
  CopyButton,
  Group,
  Stack,
  Text,
  Title,
  UnstyledButton,
} from "@mantine/core";
import { buildTeamContactMailto, resolveTeamContactEmails } from "@utils/team-contact-mailto";
import {
  experienceGenderLabels,
  nextFinderStep,
  TEAM_EXPERIENCE_LABELS,
  type TeamExperienceId,
  type TeamGender,
} from "@utils/team-finder";
import { formatTrainingSlots } from "@utils/team-training-format";
import { useLocations, useMembers } from "@webapp/hooks/dataQueries";
import { useState, useMemo, type RefObject } from "react";
import type { Team } from "@/lib/db/types";

type ContactMode = "banner" | "finder" | "contact";

export default function TeamFinderContact({
  teams,
  initialMembers,
  selectedTeamId,
  mode,
  onModeChange,
  onSelectTeam,
  experienceFromFinder,
  contactSectionRef,
}: {
  teams: Team[];
  initialMembers?: Awaited<ReturnType<typeof useMembers>>["data"];
  selectedTeamId: string | null;
  mode: ContactMode;
  onModeChange: (mode: ContactMode) => void;
  onSelectTeam: (teamId: string, experience?: TeamExperienceId | null) => void;
  experienceFromFinder: TeamExperienceId | null;
  contactSectionRef: RefObject<HTMLDivElement | null>;
}) {
  const { data: members } = useMembers(
    initialMembers ? { initialData: initialMembers } : undefined,
  );
  const { data: locations } = useLocations();
  const [experience, setExperience] = useState<TeamExperienceId | null>(null);
  const [gender, setGender] = useState<TeamGender | null>(null);
  const [teamSwitcherOpen, setTeamSwitcherOpen] = useState(false);

  const step = useMemo(
    () => nextFinderStep(teams, experience, gender),
    [teams, experience, gender],
  );

  const selectedTeam = teams.find((team) => team.id === selectedTeamId) ?? null;
  const recipients = selectedTeam
    ? resolveTeamContactEmails(selectedTeam, members?.items ?? [])
    : [];
  const mailtoHref = selectedTeam
    ? buildTeamContactMailto({
        teamName: selectedTeam.name,
        recipients,
        experience: experienceFromFinder,
      })
    : "#";

  const clearFinderAnswers = () => {
    setExperience(null);
    setGender(null);
  };

  const openFinder = () => {
    clearFinderAnswers();
    setTeamSwitcherOpen(false);
    onModeChange("finder");
  };

  const goToBanner = () => {
    clearFinderAnswers();
    setTeamSwitcherOpen(false);
    onModeChange("banner");
  };

  return (
    <Box
      ref={contactSectionRef}
      id="team-kontakt"
      tabIndex={-1}
      mt="xl"
      p={{ base: "md", sm: "lg" }}
      bg="white"
      style={{
        borderRadius: 12,
        outline: "none",
        scrollMarginTop: 96,
        border: "1px solid var(--mantine-color-gray-2)",
      }}
    >
      {mode === "banner" && (
        <UnstyledButton
          onClick={openFinder}
          w="100%"
          p="md"
          style={{
            borderRadius: 8,
            background: "var(--mantine-color-aquahaze-1, #e6f3f5)",
            textAlign: "left",
          }}
        >
          <Group justify="space-between" wrap="wrap" gap="sm">
            <Stack gap={4}>
              <Text fw={700} c="blumine">
                Unsicher, welches Team passt?
              </Text>
              <Text size="sm" c="dimmed">
                In zwei Schritten das passende Angebot finden und direkt kontaktieren.
              </Text>
            </Stack>
            <Text fw={600} c="turquoise">
              Team finden & Kontakt ›
            </Text>
          </Group>
        </UnstyledButton>
      )}

      {mode === "finder" && (
        <Stack gap="md">
          <Group justify="space-between" align="flex-start">
            <Stack gap={4}>
              <Title order={3} c="blumine">
                Team-Finder
              </Title>
              <Text size="sm" c="dimmed">
                Antworten basieren auf den aktuell eingetragenen Mannschaften.
              </Text>
            </Stack>
            <Button variant="subtle" color="gray" size="compact-sm" onClick={goToBanner}>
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
                    variant="light"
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
              <Group gap="xs">
                <Button
                  variant="subtle"
                  size="compact-sm"
                  onClick={() => {
                    setExperience(null);
                    setGender(null);
                  }}
                >
                  ← Zurück
                </Button>
              </Group>
              <Text fw={600}>Welches Angebot suchst du?</Text>
              <Group gap="xs">
                {step.options.map((option) => (
                  <Button
                    key={option}
                    variant="light"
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
              <Group gap="xs">
                <Button
                  variant="subtle"
                  size="compact-sm"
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
              </Group>
              <Text fw={600}>Passende Mannschaften</Text>
              {step.teams.length === 0 ? (
                <Text size="sm" c="dimmed">
                  Keine Mannschaft gefunden — bitte eine andere Auswahl treffen.
                </Text>
              ) : (
                <Stack gap="sm">
                  {step.teams.map((team) => {
                    const meta = [team.league, team.ageGroup].filter(Boolean).join(" · ");
                    const slots = formatTrainingSlots(team.trainingSchedules, locations?.items, {
                      compact: true,
                    });
                    return (
                      <Box
                        key={team.id}
                        p="sm"
                        style={{
                          borderRadius: 8,
                          border: "1px solid var(--mantine-color-gray-2)",
                        }}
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
                          {team.description && <Text size="sm">{team.description}</Text>}
                          <Button
                            mt={4}
                            size="compact-sm"
                            color="turquoise"
                            w="fit-content"
                            onClick={() => {
                              setTeamSwitcherOpen(false);
                              onSelectTeam(team.id, step.experience);
                            }}
                          >
                            Kontakt aufnehmen
                          </Button>
                        </Stack>
                      </Box>
                    );
                  })}
                </Stack>
              )}
            </Stack>
          )}
        </Stack>
      )}

      {mode === "contact" && selectedTeam && (
        <Stack gap="md">
          <Stack gap={4}>
            <Title order={3} c="blumine">
              Kontakt: {selectedTeam.name}
            </Title>
            <Text size="sm" c="dimmed">
              Öffne deine E-Mail-App mit vorausgefüllter Anfrage — oder kopiere die Adresse für
              Webmail.
            </Text>
          </Stack>

          {selectedTeam.description && <Text size="sm">{selectedTeam.description}</Text>}

          <Button component="a" href={mailtoHref} color="turquoise" size="md">
            E-Mail-App öffnen
          </Button>

          <Stack gap={4}>
            <Text size="sm" fw={600}>
              Empfänger
            </Text>
            {recipients.map((email) => (
              <Group key={email} gap="xs" wrap="nowrap">
                <Anchor href={`mailto:${email}`} size="sm">
                  {email}
                </Anchor>
                <CopyButton value={email}>
                  {({ copied, copy }) => (
                    <Button size="compact-xs" variant="subtle" onClick={copy}>
                      {copied ? "Kopiert" : "Kopieren"}
                    </Button>
                  )}
                </CopyButton>
              </Group>
            ))}
          </Stack>

          <Group gap="xs">
            <Button
              variant="light"
              color="blumine"
              aria-pressed={teamSwitcherOpen}
              onClick={() => setTeamSwitcherOpen((open) => !open)}
            >
              Mannschaft wechseln
            </Button>
            <Button variant="outline" color="blumine" onClick={openFinder}>
              Team-Finder starten
            </Button>
          </Group>

          {teamSwitcherOpen && (
            <Stack gap="xs">
              <Text size="sm" fw={600}>
                Mannschaft auswählen
              </Text>
              <Group gap="xs">
                {teams.map((team) => {
                  const selected = team.id === selectedTeam.id;
                  return (
                    <Button
                      key={team.id}
                      size="compact-sm"
                      variant={selected ? "filled" : "light"}
                      color="blumine"
                      aria-pressed={selected}
                      onClick={() => {
                        onSelectTeam(team.id);
                        setTeamSwitcherOpen(false);
                      }}
                    >
                      {team.name}
                    </Button>
                  );
                })}
              </Group>
            </Stack>
          )}
        </Stack>
      )}
    </Box>
  );
}
