import { Center, Stack, Text } from "@mantine/core";
import { createFileRoute } from "@tanstack/react-router";
import HomeTeamGrid from "@webapp/components/homepage/HomeTeamGrid";
import PageWithHeading from "@webapp/components/layout/PageWithHeading";
import { getHomeMembersFn } from "@webapp/server/functions/members";
import { listTeamsFn } from "@webapp/server/functions/teams";
import { berlinCalendarToday } from "@webapp/utils/berlinCalendarDay";
import { buildRouteHead } from "@webapp/utils/seo";

export const Route = createFileRoute("/_layout/teams/")({
  loader: async () => {
    const [data, members] = await Promise.all([
      listTeamsFn(),
      getHomeMembersFn(),
    ]);
    return {
      teams: data.items,
      members,
      /** Europe/Berlin calendar day — shared by SSR HTML and client hydration. */
      pictureSeed: berlinCalendarToday(),
    };
  },
  head: () =>
    buildRouteHead({
      title: "Mannschaften",
      description:
        "Alle Volleyball-Mannschaften des VC Müllheim – Damen, Herren und Jugend mit Trainingszeiten und Kontakt.",
      path: "/teams",
    }),
  component: RouteComponent,
});

function RouteComponent() {
  const { teams, members, pictureSeed } = Route.useLoaderData();
  return (
    <PageWithHeading title="Mannschaften">
      <Stack gap="md">
        <Center>
          <Text>
            Zurzeit umfasst unser Verein {teams.length}{" "}
            {teams.length > 1 ? "Mannschaften" : "Mannschaft"}:
          </Text>
        </Center>
        <HomeTeamGrid
          teams={teams}
          initialMembers={members}
          pictureSeed={pictureSeed}
        />
      </Stack>
    </PageWithHeading>
  );
}
