import type { LeagueMatch } from "@/lambda/sams/types";
import dayjs from "dayjs";
import customParseFormat from "dayjs/plugin/customParseFormat";
import timezone from "dayjs/plugin/timezone";
import utc from "dayjs/plugin/utc";
import { buildSportsEventJsonLd, canonicalUrl } from "./seo";

dayjs.extend(customParseFormat);
dayjs.extend(utc);
dayjs.extend(timezone);

export function leagueMatchToSportsEventJsonLd(
  match: LeagueMatch,
  pagePath: string,
) {
  if (!match.date || !match.time) {
    return null;
  }
  const start = dayjs.tz(
    `${match.date} ${match.time}`,
    "YYYY-MM-DD HH:mm",
    "Europe/Berlin",
  );
  if (!start.isValid()) {
    return null;
  }

  // SAMS `host` is the home/Ausrichter team UUID and may be team2 (cup / some leagues).
  // When host is unset, keep the historical default: team1 home, team2 away.
  const hostIsTeam2 =
    Boolean(match.host?.trim()) && match.team2.uuid === match.host?.trim();
  const homeTeam = hostIsTeam2 ? match.team2 : match.team1;
  const awayTeam = hostIsTeam2 ? match.team1 : match.team2;

  return buildSportsEventJsonLd({
    name: `${match.team1.name} vs ${match.team2.name}`,
    startDate: start.toISOString(),
    locationName: match.location?.name?.trim() || undefined,
    locationStreet: match.location?.street?.trim() || undefined,
    locationPostal: match.location?.postal?.trim() || undefined,
    locationCity: match.location?.city?.trim() || undefined,
    homeTeamName: homeTeam.name,
    awayTeamName: awayTeam.name,
    url: canonicalUrl(pagePath),
  });
}
