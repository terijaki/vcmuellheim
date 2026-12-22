import { handleGetUpcomingEvents } from "../functions/events.server";
import { handleListLocations } from "../functions/locations.server";
import { handleListPublicMembers } from "../functions/members.server";
import { handleGetPublishedNews } from "../functions/news.server";
import { handleGetCurrentTermine } from "../functions/sams.server";
import { handleListTeams } from "../functions/teams.server";
import type { LlmsFullInput } from "@webapp/utils/llms-full-txt";

export async function collectLlmsFullData(): Promise<LlmsFullInput> {
  const [
    teamsResult,
    locationsResult,
    membersResult,
    eventsResult,
    newsResult,
    termineResult,
  ] = await Promise.allSettled([
    handleListTeams(),
    handleListLocations(),
    handleListPublicMembers(),
    handleGetUpcomingEvents({ limit: 20 }),
    handleGetPublishedNews({ limit: 20 }),
    handleGetCurrentTermine({ range: "future" }),
  ]);

  const teams =
    teamsResult.status === "fulfilled"
      ? teamsResult.value.items.map((team) => ({
          name: team.name,
          slug: team.slug,
          league: team.league,
          ageGroup: team.ageGroup,
          trainerIds: team.trainerIds,
          trainingSchedules: team.trainingSchedules,
        }))
      : [];

  const locations =
    locationsResult.status === "fulfilled"
      ? locationsResult.value.items.map((location) => ({
          id: location.id,
          name: location.name,
          street: location.street,
          postal: location.postal,
          city: location.city,
        }))
      : [];

  const coaches =
    membersResult.status === "fulfilled"
      ? membersResult.value.items.map((member) => ({
          id: member.id,
          name: member.name,
          proxyEmail: member.proxyEmail,
        }))
      : [];

  const events =
    eventsResult.status === "fulfilled"
      ? eventsResult.value.items.map((event) => ({
          id: event.id,
          title: event.title,
          startDate: event.startDate,
          location: event.location,
        }))
      : [];

  const news =
    newsResult.status === "fulfilled"
      ? newsResult.value.items.map((article) => ({
          id: article.id,
          title: article.title,
          excerpt: article.excerpt,
          createdAt: article.createdAt,
        }))
      : [];

  const matches =
    termineResult.status === "fulfilled"
      ? (termineResult.value?.matchesWithMeta ?? [])
          .filter((match) => !match.hasResult)
          .slice(0, 15)
          .map((match) => ({
            date: match.date,
            time: match.time,
            team1Name: match.team1.name,
            team2Name: match.team2.name,
            locationName: match.location?.name,
            isHomeGame: match.isHomeGame,
          }))
      : [];

  if (teamsResult.status === "rejected") {
    console.error("llms-full.txt: failed to load teams", teamsResult.reason);
  }
  if (locationsResult.status === "rejected") {
    console.error(
      "llms-full.txt: failed to load locations",
      locationsResult.reason,
    );
  }
  if (membersResult.status === "rejected") {
    console.error(
      "llms-full.txt: failed to load members",
      membersResult.reason,
    );
  }
  if (eventsResult.status === "rejected") {
    console.error("llms-full.txt: failed to load events", eventsResult.reason);
  }
  if (newsResult.status === "rejected") {
    console.error("llms-full.txt: failed to load news", newsResult.reason);
  }
  if (termineResult.status === "rejected") {
    console.error(
      "llms-full.txt: failed to load matches",
      termineResult.reason,
    );
  }

  return { teams, locations, coaches, events, matches, news };
}
