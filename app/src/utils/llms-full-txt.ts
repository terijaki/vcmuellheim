import { Club, SAMS } from "@project.config";
import dayjs from "dayjs";
import "dayjs/locale/de";
import weekday from "dayjs/plugin/weekday";
import { canonicalUrl } from "./seo";

dayjs.locale("de");
dayjs.extend(weekday);

export type LlmsFullLocation = {
  id: string;
  name: string;
  street: string;
  postal: string;
  city: string;
};

export type LlmsFullCoach = {
  id: string;
  name: string;
  proxyEmail?: string | null;
};

export type LlmsFullTrainingSchedule = {
  days: number[];
  startTime: string;
  endTime: string;
  locationId: string;
};

export type LlmsFullTeam = {
  name: string;
  slug: string;
  league?: string | null;
  ageGroup?: string | null;
  trainerIds?: string[];
  trainingSchedules?: LlmsFullTrainingSchedule[];
};

export type LlmsFullEvent = {
  id: string;
  title: string;
  startDate: string;
  location?: string | null;
};

export type LlmsFullMatch = {
  date?: string | null;
  time?: string | null;
  team1Name: string;
  team2Name: string;
  locationName?: string | null;
  isHomeGame?: boolean;
};

export type LlmsFullNews = {
  id: string;
  title: string;
  excerpt?: string | null;
  createdAt: string;
};

export type LlmsFullInput = {
  teams: LlmsFullTeam[];
  locations: LlmsFullLocation[];
  coaches: LlmsFullCoach[];
  events: LlmsFullEvent[];
  matches: LlmsFullMatch[];
  news: LlmsFullNews[];
};

function formatScheduleDays(days: number[]): string {
  const names = days.map((d) => `${dayjs().weekday(d).format("dddd")}s`);
  if (names.length === 0) return "";
  if (names.length === 1) return names[0];
  if (names.length === 2) return `${names[0]} & ${names[1]}`;
  return `${names.slice(0, -1).join(", ")} & ${names[names.length - 1]}`;
}

function formatLocationLine(location: LlmsFullLocation | undefined): string {
  if (!location) return "";
  return `${location.name}, ${location.street}, ${location.postal} ${location.city}`;
}

export function buildLlmsFullTxt(input: LlmsFullInput): string {
  const locationById = new Map(
    input.locations.map((location) => [location.id, location]),
  );
  const coachById = new Map(input.coaches.map((coach) => [coach.id, coach]));

  const sortedTeams = [...input.teams].sort((a, b) =>
    a.name.localeCompare(b.name, "de"),
  );
  const teamSections = sortedTeams.flatMap((team) => {
    const metaParts = [team.league, team.ageGroup].filter(Boolean);
    const header =
      metaParts.length > 0
        ? `### ${team.name} (${metaParts.join(", ")})`
        : `### ${team.name}`;
    const lines = [
      header,
      "",
      `- Seite: ${canonicalUrl(`/teams/${team.slug}`)}`,
    ];

    const schedules = team.trainingSchedules ?? [];
    if (schedules.length > 0) {
      lines.push("- Training:");
      for (const schedule of schedules) {
        const location = locationById.get(schedule.locationId);
        const days = formatScheduleDays(schedule.days);
        const time = `${schedule.startTime}–${schedule.endTime} Uhr`;
        const hall = formatLocationLine(location);
        lines.push(`  - ${days} ${time}${hall ? ` — ${hall}` : ""}`);
      }
    }

    const coachIds = team.trainerIds ?? [];
    const coaches = coachIds
      .map((id) => coachById.get(id))
      .filter((coach): coach is LlmsFullCoach => coach != null);
    if (coaches.length > 0) {
      lines.push("- Trainer (öffentlich):");
      for (const coach of coaches) {
        const email = coach.proxyEmail?.trim();
        lines.push(`  - ${coach.name}${email ? ` <${email}>` : ""}`);
      }
    }

    lines.push("");
    return lines;
  });

  const upcomingEvents = [...input.events]
    .sort((a, b) => a.startDate.localeCompare(b.startDate))
    .slice(0, 10);
  const eventLines =
    upcomingEvents.length === 0
      ? ["Keine anstehenden Vereinsveranstaltungen."]
      : upcomingEvents.map((event) => {
          const when = dayjs(event.startDate).format("DD.MM.YYYY HH:mm");
          const location = event.location?.trim();
          return `- [${event.title}](${canonicalUrl(`/termine/${event.id}`)}) — ${when}${location ? `, ${location}` : ""}`;
        });

  const upcomingMatches = input.matches.slice(0, 15);
  const matchLines =
    upcomingMatches.length === 0
      ? ["Keine anstehenden Spiele geladen."]
      : upcomingMatches.map((match) => {
          const when = [match.date, match.time].filter(Boolean).join(" ");
          const venue = match.locationName?.trim();
          const homeTag = match.isHomeGame ? " (Heim)" : "";
          return `- ${when}: ${match.team1Name} vs ${match.team2Name}${homeTag}${venue ? ` — ${venue}` : ""}`;
        });

  const newsItems = [...input.news]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 15);
  const newsLines =
    newsItems.length === 0
      ? ["Keine veröffentlichten News."]
      : newsItems.map((article) => {
          const summary = article.excerpt?.trim();
          return `- [${article.title}](${canonicalUrl(`/news/${article.id}`)})${summary ? ` — ${summary}` : ""}`;
        });

  return [
    `# ${Club.shortName} — vollständige Übersicht`,
    "",
    `Diese Datei ergänzt [${Club.url}/llms.txt](${canonicalUrl("/llms.txt")}) mit Trainingszeiten, öffentlichen Trainerkontakten, Terminen und News.`,
    "",
    "## Verein",
    "",
    `${Club.name} ist ein Volleyballverein in ${Club.city} (${Club.postalCode}).`,
    `Verband: ${SAMS.association.name} (${SAMS.association.shortName}).`,
    `Sport: Volleyball.`,
    "",
    "## Kontakt & Probetraining",
    "",
    `- E-Mail: ${Club.email}`,
    `- Website: ${Club.url}`,
    "- Interessierte melden sich für ein Probetraining bei der jeweiligen Mannschaft (Trainer/Ansprechpersonen auf den Teamseiten) oder unter der Vereins-E-Mail.",
    "",
    "## Mannschaften",
    "",
    ...teamSections,
    "## Anstehende Vereinsveranstaltungen",
    "",
    ...eventLines,
    "",
    "## Anstehende Spiele",
    "",
    ...matchLines,
    "",
    "## Aktuelle News",
    "",
    ...newsLines,
    "",
    "## Weitere Seiten",
    "",
    `- Kurzfassung für Agenten: ${canonicalUrl("/llms.txt")}`,
    `- News-Feed (RSS): ${canonicalUrl("/rss.xml")}`,
    `- Termine: ${canonicalUrl("/termine")}`,
    `- Live-Ergebnisse: ${canonicalUrl("/live")}`,
    `- Tabellen: ${canonicalUrl("/tabelle")}`,
    "",
  ].join("\n");
}
