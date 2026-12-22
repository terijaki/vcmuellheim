import { Club, SAMS } from "@project.config";
import { canonicalUrl } from "./seo";

export type LlmsTeamSummary = {
  name: string;
  slug: string;
  league?: string | null;
};

export function buildLlmsTxt(teams: LlmsTeamSummary[]): string {
  const sortedTeams = [...teams].sort((a, b) =>
    a.name.localeCompare(b.name, "de"),
  );
  const teamLines = sortedTeams.map((team) => {
    const leagueSuffix = team.league ? ` (${team.league})` : "";
    return `- [${team.name}${leagueSuffix}](${canonicalUrl(`/teams/${team.slug}`)})`;
  });

  return [
    `# ${Club.shortName}`,
    "",
    `${Club.name} ist ein Volleyballverein in ${Club.city} (${Club.postalCode}).`,
    `Verband: ${SAMS.association.name} (${SAMS.association.shortName}).`,
    "",
    "## Öffentlicher Kontakt",
    "",
    `- E-Mail: ${Club.email}`,
    `- Website: ${Club.url}`,
    "",
    "## Probetraining",
    "",
    "Interessierte können sich für ein Probetraining bei der jeweiligen Mannschaft melden.",
    `Übersicht aller Mannschaften: ${canonicalUrl("/teams")} (Trainer und Ansprechpersonen auf den Teamseiten).`,
    `Allgemeine Anfragen: ${Club.email}`,
    "",
    "## Mannschaften",
    "",
    ...teamLines,
    "",
    "## Wichtige Seiten",
    "",
    `- Ausführliche Agenten-Übersicht: ${canonicalUrl("/llms-full.txt")}`,
    `- News-Feed (RSS): ${canonicalUrl("/rss.xml")}`,
    `- News: ${canonicalUrl("/news")}`,
    `- Termine & Spielplan: ${canonicalUrl("/termine")}`,
    `- Live-Ergebnisse: ${canonicalUrl("/live")}`,
    `- Tabellen: ${canonicalUrl("/tabelle")}`,
    `- Fotogalerie: ${canonicalUrl("/fotos")}`,
    `- Vereinsbus: ${canonicalUrl("/bus")}`,
    `- Impressum: ${canonicalUrl("/impressum")}`,
    `- Datenschutz: ${canonicalUrl("/datenschutz")}`,
    "",
  ].join("\n");
}
