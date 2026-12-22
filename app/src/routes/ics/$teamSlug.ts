/**
 * ICS calendar API route — /ics/$teamSlug
 *
 * Returns an iCalendar (.ics) file combining SAMS match data and custom DynamoDB events.
 * teamSlug can be "all", "home", or a specific team slug (e.g. "herren1").
 * The .ics file extension is stripped automatically.
 */

import type { LeagueMatch } from "@/lambda/sams/types";
import {
  loadScheduleMatchesForSamsTeamUuids,
  resolveExpandedSamsTeamUuidSet,
} from "@webapp/server/functions/sams.server";
import { Club } from "@project.config";
import { createFileRoute } from "@tanstack/react-router";
import { formatSamsMatchLocationLine } from "@/utils/format-sams-match-location";
import { filterHomeMatches } from "@/utils/sams-match-filter";
import { resolveSamsMatchSeriesLabel } from "@/utils/sams";
import dayjs from "dayjs";
import customParseFormat from "dayjs/plugin/customParseFormat";
import timezone from "dayjs/plugin/timezone";
import utc from "dayjs/plugin/utc";
import { generateIcsCalendar, type IcsCalendar, type IcsEvent } from "ts-ics";
import { eventRepository } from "@/lib/db/repositories/content-entities-repository";
import { teamRepository } from "@/lib/db/repositories/team-repository";
import { eventSchema, teamSchema } from "@/lib/db/schemas";
import type { Event } from "@/lib/db/types";

dayjs.extend(customParseFormat);
dayjs.extend(utc);
dayjs.extend(timezone);

async function fetchCustomEvents(teamId?: string): Promise<Event[]> {
  const fourteenDaysAgo = dayjs().subtract(14, "day").toISOString();
  const events = await eventRepository.listFromStartDate(fourteenDaysAgo);
  const filtered = teamId
    ? events.filter((event) => (event.teamIds ?? []).includes(teamId))
    : events;
  return filtered.map((item) => eventSchema.parse(item));
}

function convertEventToIcs(event: Event, timestamp: Date): IcsEvent {
  const startTime = dayjs(event.startDate);
  const endTime = event.endDate ? dayjs(event.endDate) : undefined;
  let duration: { hours: number; minutes?: number } | { minutes: number } = {
    hours: 2,
  };
  if (endTime?.isValid()) {
    const durationMinutes = endTime.diff(startTime, "minute");
    if (durationMinutes > 0) {
      if (durationMinutes >= 60) {
        const hours = Math.floor(durationMinutes / 60);
        const remainingMinutes = durationMinutes % 60;
        duration =
          remainingMinutes > 0
            ? { hours, minutes: remainingMinutes }
            : { hours };
      } else {
        duration = { minutes: durationMinutes };
      }
    }
  }
  return {
    start: { date: startTime.toDate(), type: "DATE-TIME" },
    duration,
    stamp: { date: timestamp, type: "DATE-TIME" },
    uid: event.id,
    summary: event.title,
    description: event.description || "",
    location: event.location || "",
  };
}

function convertMatchToIcs(
  match: LeagueMatch,
  teamLeagueName: string | undefined,
  timestamp: Date,
): IcsEvent | null {
  if (!match.date || !match.time) return null;
  const startTime = dayjs
    .tz(`${match.date} ${match.time}`, "YYYY-MM-DD HH:mm", "Europe/Berlin")
    .utc();
  if (!startTime.isValid()) return null;

  const hostTeam =
    match.host &&
    (match.team1.uuid === match.host || match.team2.uuid === match.host)
      ? match.team1.uuid === match.host
        ? match.team1
        : match.team2
      : undefined;
  const guestTeam = hostTeam
    ? hostTeam.uuid === match.team1.uuid
      ? match.team2
      : match.team1
    : undefined;

  const seriesLabel = resolveSamsMatchSeriesLabel({
    competitionName: match.competitionName,
    leagueName: teamLeagueName,
  });
  const baseDesc = [
    seriesLabel,
    hostTeam ? `Heim: ${hostTeam.name}` : null,
    guestTeam ? `Gast: ${guestTeam.name}` : null,
  ]
    .filter(Boolean)
    .join(", ");
  const score = match.result?.setPoints;
  const description = score ? `Ergebnis: ${score}, ${baseDesc}` : baseDesc;
  const summary = seriesLabel
    ? `${match.team1.name} vs ${match.team2.name} (${seriesLabel})`
    : `${match.team1.name} vs ${match.team2.name}`;

  return {
    start: { date: startTime.toDate(), type: "DATE-TIME" },
    duration: { hours: 3 },
    stamp: { date: timestamp, type: "DATE-TIME" },
    uid: match.uuid,
    summary,
    description,
    location: formatSamsMatchLocationLine(match.location),
  };
}

export const Route = createFileRoute("/ics/$teamSlug")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        try {
          const teamSlug = (params.teamSlug || "all")
            .replace(/\.ics$/i, "")
            .toLowerCase();

          let teamSamsUuids: string[] = [];
          let teamId: string | undefined;
          let teamLeagueName: string | undefined;
          let calendarTitle: string = Club.shortName;

          const isClubWideCalendar =
            !teamSlug || teamSlug === "all" || teamSlug === "home";
          const homeGamesOnly = teamSlug === "home";

          if (isClubWideCalendar) {
            calendarTitle = homeGamesOnly
              ? `${calendarTitle} - Heimspiele`
              : `${calendarTitle} - Vereinskalender`;
            const allTeams = await teamRepository.listAll();
            teamSamsUuids = allTeams
              .map((t) => teamSchema.parse(t).sbvvTeamId)
              .filter((id): id is string => !!id);
          } else {
            const foundTeamRaw = await teamRepository.getBySlug(teamSlug);
            const foundTeam = foundTeamRaw
              ? teamSchema.parse(foundTeamRaw)
              : null;
            if (!foundTeam) {
              return new Response("Team nicht gefunden", {
                status: 404,
                headers: {
                  "Content-Type": "text/plain",
                  "Cache-Control": "public, max-age=3600",
                },
              });
            }
            if (foundTeam.name)
              calendarTitle = `${calendarTitle} - ${foundTeam.name}`;
            if (foundTeam.league) teamLeagueName = foundTeam.league;
            if (foundTeam.sbvvTeamId) teamSamsUuids = [foundTeam.sbvvTeamId];
            teamId = foundTeam.id;
          }

          const timestamp = new Date();
          const matches =
            await loadScheduleMatchesForSamsTeamUuids(teamSamsUuids);
          const ownedTeamUuids = homeGamesOnly
            ? await resolveExpandedSamsTeamUuidSet(teamSamsUuids)
            : new Set(teamSamsUuids);
          const scopedMatches = homeGamesOnly
            ? filterHomeMatches(matches, ownedTeamUuids)
            : matches;
          const matchEvents = scopedMatches
            .map((match) => convertMatchToIcs(match, teamLeagueName, timestamp))
            .filter((e): e is IcsEvent => e !== null);

          // Home-games calendar is match-only; keep club/team event feeds on all/team calendars.
          const customEvents = homeGamesOnly
            ? []
            : await fetchCustomEvents(teamId);
          const customIcsEvents = customEvents.map((evt) =>
            convertEventToIcs(evt, timestamp),
          );

          const icsCalendar: IcsCalendar = {
            prodId: Club.shortName,
            version: "2.0",
            events: [...matchEvents, ...customIcsEvents],
            name: calendarTitle,
          };

          return new Response(generateIcsCalendar(icsCalendar), {
            status: 200,
            headers: {
              "Content-Type": "text/calendar; charset=utf-8",
              "Content-Disposition": `attachment; filename="${teamSlug || "all"}.ics"`,
              "Cache-Control": "public, max-age=1800, s-maxage=1800",
            },
          });
        } catch (error) {
          console.error("Error generating calendar:", error);
          return new Response(
            "Es gab ein Problem beim Erzeugen des Kalenders",
            {
              status: 500,
              headers: {
                "Content-Type": "text/plain",
                "Cache-Control": "public, max-age=3600",
              },
            },
          );
        }
      },
    },
  },
});
