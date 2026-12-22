import {
  Box,
  Button,
  Card,
  Flex,
  Group,
  Image,
  Stack,
  Text,
} from "@mantine/core";
import {
  buildTeamContactMailto,
  resolveTeamContactEmails,
} from "@utils/team-contact-mailto";
import { formatTrainingSlots } from "@utils/team-training-format";
import { useFileUrl, useLocations } from "@webapp/hooks/dataQueries";
import type { PublicMember } from "@webapp/server/functions/members";
import {
  DEFAULT_SHUFFLE_SEED,
  pickDailyTeamPictureKey,
} from "@webapp/utils/seededShuffle";
import type { Team } from "@/lib/db/types";
import { ButtonLink } from "../CustomLink";

const CLUB_LOGO_FALLBACK = "/assets/logos/logo-366273-250.png";

export default function TeamBandRow({
  team,
  members,
  pictureSeed = DEFAULT_SHUFFLE_SEED,
}: {
  team: Team;
  members: readonly PublicMember[];
  /** Europe/Berlin calendar day — shared by SSR HTML and client hydration. */
  pictureSeed?: string;
}) {
  const { data: locations } = useLocations();
  const pictureKey = pickDailyTeamPictureKey(
    team.pictureS3Keys,
    team.id,
    pictureSeed,
  );
  const { data: pictureUrl } = useFileUrl(pictureKey);

  const metaParts = [team.league, team.ageGroup].filter(Boolean);
  const desktopSlots = formatTrainingSlots(
    team.trainingSchedules,
    locations?.items,
    {
      compact: false,
    },
  );
  const mobileSlots = formatTrainingSlots(
    team.trainingSchedules,
    locations?.items,
    {
      compact: true,
    },
  );

  const recipients = resolveTeamContactEmails(team, members);
  const mailtoHref = buildTeamContactMailto({
    teamName: team.name,
    recipients,
  });

  return (
    <Card
      withBorder
      shadow="xs"
      radius="md"
      bg="white"
      px={{ base: "sm", sm: "md" }}
      py="sm"
    >
      {/* Desktop: 4-column horizontal row */}
      <Flex gap="md" align="center" justify="space-between" visibleFrom="sm">
        <Group
          gap="md"
          wrap="nowrap"
          style={{ flex: 1, minWidth: 0 }}
          align="center"
        >
          <TeamThumbnail pictureUrl={pictureUrl} size={56} />

          <Stack gap={2} style={{ minWidth: 0, flex: "1 1 180px" }}>
            <Text fw={600} c="blumine" lh={1.3}>
              {team.name}
            </Text>
            {metaParts.length > 0 && (
              <Text size="sm" c="dimmed">
                {metaParts.join(" · ")}
              </Text>
            )}
          </Stack>

          {desktopSlots.length > 0 && (
            <Stack gap={0} style={{ flex: "1 1 240px", minWidth: 0 }}>
              {desktopSlots.map((slot, idx) => (
                <Text key={`${idx}-${slot}`} size="sm">
                  {slot}
                </Text>
              ))}
            </Stack>
          )}
        </Group>

        <Group gap="xs" wrap="nowrap" style={{ flexShrink: 0 }}>
          <ButtonLink
            to="/teams/$slug"
            params={{ slug: team.slug }}
            variant="filled"
            color="blumine"
            size="compact-sm"
          >
            Zur Mannschaft
          </ButtonLink>
          <Button
            component="a"
            href={mailtoHref}
            variant="outline"
            color="blumine"
            size="compact-sm"
          >
            Kontakt
          </Button>
        </Group>
      </Flex>

      {/* Mobile: thumbnail + info, then 50/50 actions */}
      <Stack gap="sm" hiddenFrom="sm">
        <Group gap="sm" wrap="nowrap" align="flex-start">
          <TeamThumbnail pictureUrl={pictureUrl} size={52} />
          <Stack gap={2} style={{ minWidth: 0, flex: 1 }}>
            <Text fw={600} c="blumine" lh={1.3}>
              {team.name}
            </Text>
            {metaParts.length > 0 && (
              <Text size="sm" c="dimmed">
                {metaParts.join(" · ")}
              </Text>
            )}
            {mobileSlots.map((slot, idx) => (
              <Text key={`${idx}-${slot}`} size="sm">
                {slot}
              </Text>
            ))}
          </Stack>
        </Group>

        <Box
          style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}
        >
          <ButtonLink
            to="/teams/$slug"
            params={{ slug: team.slug }}
            variant="filled"
            color="blumine"
            size="compact-sm"
            fullWidth
          >
            Zur Mannschaft
          </ButtonLink>
          <Button
            component="a"
            href={mailtoHref}
            variant="outline"
            color="blumine"
            size="compact-sm"
            fullWidth
          >
            Kontakt
          </Button>
        </Box>
      </Stack>
    </Card>
  );
}

function TeamThumbnail({
  pictureUrl,
  size,
}: {
  pictureUrl?: string | null;
  size: number;
}) {
  return (
    <Box
      w={size}
      h={size}
      style={{
        flexShrink: 0,
        borderRadius: 6,
        overflow: "hidden",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: pictureUrl
          ? "var(--mantine-color-aquahaze-0, #f0f7f8)"
          : undefined,
      }}
    >
      {pictureUrl ? (
        <Image src={pictureUrl} alt="" w="100%" h="100%" fit="cover" />
      ) : (
        <Image src={CLUB_LOGO_FALLBACK} alt="" w="100%" h="100%" fit="cover" />
      )}
    </Box>
  );
}
