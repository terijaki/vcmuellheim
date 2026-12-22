import {
  Box,
  Center,
  Container,
  Group,
  Skeleton,
  Stack,
  Text,
} from "@mantine/core";
import { numberToGermanWord } from "@webapp/utils/numberToGermanWord";
import { useMembers, useTeams } from "../../hooks/dataQueries";
import SectionHeading from "../layout/SectionHeading";
import HomeTeamGrid from "./HomeTeamGrid";
import ScrollAnchor from "./ScrollAnchor";

export default function HomeTeams({
  initialTeams,
  initialMembers,
  pictureSeed,
}: {
  initialTeams?: Awaited<ReturnType<typeof useTeams>>["data"];
  initialMembers?: Awaited<ReturnType<typeof useMembers>>["data"];
  /** Europe/Berlin calendar day — shared by SSR HTML and client hydration. */
  pictureSeed?: string;
} = {}) {
  const { data, isLoading } = useTeams(
    initialTeams ? { initialData: initialTeams } : undefined,
  );
  const teams = data?.items;

  const numberOfTeams = teams?.length || 0;
  // turn number to equivalent word, eg. 2 = zwei
  const teamNumber = numberToGermanWord(numberOfTeams, {
    uppercase: false,
    indefinite_eine: true,
  });

  const hasTeamResults = !!teams && teams.length > 0;

  return (
    <Box bg="aquahaze">
      <ScrollAnchor name="mannschaften" />
      <Container size="xl" py="xl" px={{ base: "lg", md: "xl" }}>
        <Stack>
          <Stack gap={0}>
            <SectionHeading text="Mannschaften" />
            {isLoading && (
              <Group gap="md" justify="center">
                <Skeleton visible height={80} maw={320} />
                <Skeleton visible height={80} maw={320} />
                <Skeleton visible height={80} maw={320} />
                <Skeleton visible height={80} maw={320} />
              </Group>
            )}

            {hasTeamResults && (
              <Center>
                <Text>
                  Zurzeit umfasst unser Verein {teamNumber}{" "}
                  {numberOfTeams > 1 ? "Mannschaften" : "Mannschaft"}:
                </Text>
              </Center>
            )}
            {!isLoading && !hasTeamResults && (
              <Center>
                <Text>Mannschaften konnten nicht geladen werden.</Text>
              </Center>
            )}
          </Stack>
          {hasTeamResults && (
            <HomeTeamGrid
              teams={teams}
              initialMembers={initialMembers}
              pictureSeed={pictureSeed}
            />
          )}
        </Stack>
      </Container>
    </Box>
  );
}
