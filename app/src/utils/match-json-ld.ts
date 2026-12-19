import type { LeagueMatch } from "@/lambda/sams/types";
import dayjs from "dayjs";
import customParseFormat from "dayjs/plugin/customParseFormat";
import timezone from "dayjs/plugin/timezone";
import utc from "dayjs/plugin/utc";
import { buildSportsEventJsonLd, canonicalUrl } from "./seo";

dayjs.extend(customParseFormat);
dayjs.extend(utc);
dayjs.extend(timezone);

export function leagueMatchToSportsEventJsonLd(match: LeagueMatch, pagePath: string) {
  if (!match.date || !match.time) {
    return null;
  }
  const start = dayjs.tz(`${match.date} ${match.time}`, "YYYY-MM-DD HH:mm", "Europe/Berlin");
  if (!start.isValid()) {
    return null;
  }

  const hostUuid = match.host?.trim();
  const hostTeam =
    hostUuid && (match.team1.uuid === hostUuid || match.team2.uuid === hostUuid)
      ? match.team1.uuid === hostUuid
        ? match.team1
        : match.team2
      : undefined;
  const guestTeam = hostTeam
    ? hostTeam.uuid === match.team1.uuid
      ? match.team2
      : match.team1
    : undefined;

  return buildSportsEventJsonLd({
    name: `${match.team1.name} vs ${match.team2.name}`,
    startDate: start.toISOString(),
    locationName: match.location?.name?.trim() || undefined,
    locationStreet: match.location?.street?.trim() || undefined,
    locationPostal: match.location?.postal?.trim() || undefined,
    locationCity: match.location?.city?.trim() || undefined,
    ...(hostTeam && guestTeam
      ? { homeTeamName: hostTeam.name, awayTeamName: guestTeam.name }
      : { competitorNames: [match.team1.name, match.team2.name] }),
    url: canonicalUrl(pagePath),
  });
}
