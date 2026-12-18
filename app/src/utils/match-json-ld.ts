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
  const locationParts = [match.location?.name, match.location?.street, match.location?.city].filter(
    Boolean,
  );
  return buildSportsEventJsonLd({
    name: `${match.team1.name} vs ${match.team2.name}`,
    startDate: start.toISOString(),
    locationName: locationParts.length > 0 ? locationParts.join(", ") : undefined,
    url: canonicalUrl(pagePath),
  });
}
