import { Club } from "@project.config";
import type { ExperienceLevel } from "@/lib/db/types";
import { EXPERIENCE_FINDER_LABELS } from "./team-finder";

export type MailtoMember = {
  id: string;
  proxyEmail?: string | null;
};

export type MailtoTeam = {
  name: string;
  pointOfContactIds?: string[] | null;
  trainerIds?: string[] | null;
};

/**
 * Resolve public proxy emails for a team (contacts first, then trainers).
 * Falls back to the club info address when nobody has a proxy email.
 */
export function resolveTeamContactEmails(
  team: MailtoTeam,
  members: readonly MailtoMember[],
  fallbackEmail: string = Club.email,
): string[] {
  const byId = new Map(members.map((member) => [member.id, member]));
  const orderedIds = [
    ...(team.pointOfContactIds ?? []),
    ...(team.trainerIds ?? []),
  ];
  const emails: string[] = [];
  const seen = new Set<string>();

  for (const id of orderedIds) {
    const member = byId.get(id);
    const email = member?.proxyEmail?.trim();
    if (!email || seen.has(email)) continue;
    seen.add(email);
    emails.push(email);
  }

  if (emails.length === 0) return [fallbackEmail];
  return emails;
}

export function buildTeamContactMailto(options: {
  teamName: string;
  recipients: readonly string[];
  experience?: ExperienceLevel | null;
}): string {
  const recipients =
    options.recipients.length > 0 ? options.recipients : [Club.email];
  const subject = `Probetraining / Anfrage: ${options.teamName}`;
  const experienceLine =
    options.experience != null
      ? `Erfahrung: ${EXPERIENCE_FINDER_LABELS[options.experience]}\n\n`
      : "";
  const body =
    `Hallo,\n\n` +
    `ich interessiere mich für ein Probetraining / Infos zur Mannschaft „${options.teamName}“.\n\n` +
    experienceLine +
    `Viele Grüße`;

  return `mailto:${recipients.join(",")}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
