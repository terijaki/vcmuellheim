import { Box, Button, Flex, Group, Image, Stack, Text } from "@mantine/core";
import { formatTrainingSlots } from "@utils/team-training-format";
import { ClubLogoFallback } from "@webapp/components/ClubLogo";
import { useFileUrl, useLocations } from "@webapp/hooks/dataQueries";
import type { Team } from "@/lib/db/types";
import { ButtonLink } from "../CustomLink";

export default function TeamBandRow({
  team,
  onContact,
}: {
  team: Team;
  onContact: (teamId: string) => void;
}) {
  const { data: locations } = useLocations();
  const pictureKey = team.pictureS3Keys?.[0];
  const { data: pictureUrl } = useFileUrl(pictureKey);

  const metaParts = [team.league, team.ageGroup].filter(Boolean);
  const desktopSlots = formatTrainingSlots(team.trainingSchedules, locations?.items, {
    compact: false,
  });
  const mobileSlots = formatTrainingSlots(team.trainingSchedules, locations?.items, {
    compact: true,
  });

  return (
    <Box
      component="article"
      py="sm"
      style={{
        borderBottom: "1px solid var(--mantine-color-gray-2)",
      }}
    >
      <Flex
        gap="md"
        align={{ base: "flex-start", sm: "center" }}
        direction={{ base: "column", sm: "row" }}
        justify="space-between"
      >
        <Group gap="md" wrap="nowrap" style={{ flex: 1, minWidth: 0 }} align="flex-start">
          <Box
            w={56}
            h={56}
            style={{
              flexShrink: 0,
              borderRadius: 8,
              overflow: "hidden",
              background: "var(--mantine-color-aquahaze-0, #f0f7f8)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            {pictureUrl ? (
              <Image src={pictureUrl} alt="" w={56} h={56} fit="cover" />
            ) : (
              <ClubLogoFallback size={28} />
            )}
          </Box>

          <Stack gap={2} style={{ minWidth: 0, flex: 1 }}>
            <Text fw={700} c="blumine" lh={1.3}>
              {team.name}
            </Text>
            {metaParts.length > 0 && (
              <Text size="sm" c="dimmed">
                {metaParts.join(" · ")}
              </Text>
            )}
            {desktopSlots.length > 0 && (
              <Stack gap={0} visibleFrom="sm">
                {desktopSlots.map((slot, idx) => (
                  <Text key={`${idx}-${slot}`} size="sm">
                    {slot}
                  </Text>
                ))}
              </Stack>
            )}
            {mobileSlots.length > 0 && (
              <Stack gap={0} hiddenFrom="sm">
                {mobileSlots.map((slot, idx) => (
                  <Text key={`${idx}-${slot}`} size="sm">
                    {slot}
                  </Text>
                ))}
              </Stack>
            )}
          </Stack>
        </Group>

        <Group gap="xs" wrap="nowrap" style={{ flexShrink: 0 }}>
          <ButtonLink
            to="/teams/$slug"
            params={{ slug: team.slug }}
            variant="light"
            color="blumine"
            size="compact-sm"
          >
            Zur Mannschaft
          </ButtonLink>
          <Button
            variant="outline"
            color="turquoise"
            size="compact-sm"
            onClick={() => onContact(team.id)}
          >
            Kontakt
          </Button>
        </Group>
      </Flex>
    </Box>
  );
}
