import {
  Badge,
  Card,
  Center,
  Divider,
  Group,
  Stack,
  Text,
  ThemeIcon,
} from "@mantine/core";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import PageWithHeading from "@webapp/components/layout/PageWithHeading";
import SharingButton from "@webapp/components/SharingButton";
import { getEventByIdFn } from "@/app/src/server/functions/events";
import { listTeamsFn } from "@/app/src/server/functions/teams";
import {
  buildBreadcrumbListJsonLd,
  buildRouteHead,
  buildSportsEventJsonLd,
  canonicalUrl,
  jsonLdScriptPayload,
} from "@webapp/utils/seo";
import dayjs from "dayjs";
import { Calendar, Clock, Info, MapPin } from "lucide-react";
import { z } from "zod";
import { useTeams } from "@/app/src/hooks/dataQueries";
import { sortTeamsByLeagueLevel } from "@utils/team-league-order";

export const Route = createFileRoute("/_layout/termine/$id")({
  loader: async ({ params }) => {
    if (!z.uuid().safeParse(params.id).success) {
      throw notFound();
    }
    const [event, teams] = await Promise.all([
      getEventByIdFn({ data: { id: params.id } }),
      listTeamsFn(),
    ]);
    if (!event) {
      throw notFound();
    }
    return { event, teams: teams.items };
  },
  head: ({ loaderData }) => {
    if (!loaderData?.event) {
      return {};
    }
    const { event, teams } = loaderData;
    const path = `/termine/${event.id}`;
    const description =
      event.description?.trim().slice(0, 160) ||
      `Veranstaltung: ${event.title} am ${dayjs(event.startDate).format("DD.MM.YYYY")}`;

    const associatedTeams =
      event.teamIds && teams
        ? teams.filter((team) => event.teamIds?.includes(team.id))
        : [];
    const sportsEvent = buildSportsEventJsonLd({
      name: event.title,
      startDate: event.startDate,
      locationName: event.location?.trim() || undefined,
      competitorNames: associatedTeams.map((team) => team.name),
      url: canonicalUrl(path),
    });
    const breadcrumbs = buildBreadcrumbListJsonLd([
      { name: "Startseite", path: "/" },
      { name: "Termine", path: "/termine" },
      { name: event.title, path },
    ]);

    return buildRouteHead({
      title: event.title,
      description,
      path,
      scripts: [
        {
          type: "application/ld+json",
          children: jsonLdScriptPayload(sportsEvent),
        },
        {
          type: "application/ld+json",
          children: jsonLdScriptPayload(breadcrumbs),
        },
      ],
    });
  },
  component: RouteComponent,
});

function RouteComponent() {
  const { event, teams: loaderTeams } = Route.useLoaderData();
  const { data: teamsData } = useTeams({
    initialData: { items: loaderTeams, lastEvaluatedKey: undefined },
  });
  const teamsList = sortTeamsByLeagueLevel(
    event.teamIds && teamsData?.items
      ? teamsData.items.filter((team) => event.teamIds?.includes(team.id))
      : [],
  );

  const { title, startDate, endDate, description, location } = event;

  const startDayjs = dayjs(startDate);
  const endDayjs = endDate ? dayjs(endDate) : null;
  const isSameDay = endDayjs ? startDayjs.isSame(endDayjs, "day") : true;

  const now = dayjs();
  const isUpcoming = startDayjs.isAfter(now);
  const isOngoing = endDayjs
    ? now.isAfter(startDayjs) && now.isBefore(endDayjs)
    : false;
  const isPast = endDayjs ? endDayjs.isBefore(now) : startDayjs.isBefore(now);

  return (
    <PageWithHeading title={title} date={new Date(startDate)}>
      <Stack gap="lg">
        <Card withBorder p="xl" radius="md">
          <Stack gap="xl">
            <Group align="flex-start">
              {isUpcoming && (
                <Badge size="lg" variant="light" color="turquoise">
                  Bevorstehend
                </Badge>
              )}
              {isOngoing && (
                <Badge size="lg" variant="light" color="gamboge">
                  Läuft gerade
                </Badge>
              )}
              {isPast && (
                <Badge size="lg" variant="light" color="onyx">
                  Vergangen
                </Badge>
              )}
              {teamsList.length > 0 &&
                teamsList.map((team) => (
                  <Link
                    to="/teams/$slug"
                    params={{ slug: team.slug }}
                    key={team.id}
                  >
                    <Badge
                      key={team.id}
                      size="lg"
                      variant="light"
                      color="blumine"
                    >
                      {team.name}
                    </Badge>
                  </Link>
                ))}
            </Group>
            <Divider />
            <Group align="flex-start" wrap="nowrap">
              <ThemeIcon size={42} radius="md" variant="light" color="blumine">
                <Calendar size={24} />
              </ThemeIcon>
              <Stack gap={4} flex={1}>
                <Text fw={600} size="sm" c="dimmed">
                  Datum & Uhrzeit
                </Text>
                <Text size="lg">{startDayjs.format("dddd, DD.MM.YYYY")}</Text>
                <Group gap="xs">
                  <Clock size={16} style={{ opacity: 0.6 }} />
                  <Text size="md" c="dimmed">
                    {isSameDay && endDayjs
                      ? `${startDayjs.format("HH:mm")} - ${endDayjs.format("HH:mm")} Uhr`
                      : endDayjs
                        ? `${startDayjs.format("HH:mm")} Uhr - ${endDayjs.format("DD.MM.YYYY HH:mm")} Uhr`
                        : `${startDayjs.format("HH:mm")} Uhr`}
                  </Text>
                </Group>
              </Stack>
            </Group>
            {location && (
              <>
                <Divider />
                <Group align="flex-start" wrap="nowrap">
                  <ThemeIcon
                    size={42}
                    radius="md"
                    variant="light"
                    color="turquoise"
                  >
                    <MapPin size={24} />
                  </ThemeIcon>
                  <Stack gap={4} flex={1}>
                    <Text fw={600} size="sm" c="dimmed">
                      Veranstaltungsort
                    </Text>
                    <Text size="lg">{location}</Text>
                  </Stack>
                </Group>
              </>
            )}

            {description && (
              <>
                <Divider />
                <Group align="flex-start" wrap="nowrap">
                  <ThemeIcon
                    size={42}
                    radius="md"
                    variant="light"
                    color="gamboge"
                  >
                    <Info size={24} />
                  </ThemeIcon>
                  <Stack gap={4} flex={1}>
                    <Text fw={600} size="sm" c="dimmed">
                      Beschreibung
                    </Text>
                    <Text size="md" style={{ whiteSpace: "pre-wrap" }}>
                      {description}
                    </Text>
                  </Stack>
                </Group>
              </>
            )}
          </Stack>
        </Card>
        <Center>
          <SharingButton label="Termin teilen" />
        </Center>
      </Stack>
    </PageWithHeading>
  );
}
