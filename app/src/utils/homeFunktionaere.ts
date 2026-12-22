import { DEFAULT_SHUFFLE_SEED, seededShuffle } from "./seededShuffle";

export type FunktionaereMember = {
  id: string;
  name: string;
  roleTitle?: string | null;
  proxyEmail?: string | null;
  avatarS3Key?: string | null;
  avatarUrl?: string;
};

export type FunktionaereTabId = "alle" | "vorstand" | "trainer" | "sonstige";

export type FunktionaereTab = {
  id: FunktionaereTabId;
  label: string;
  /** Narrow-mobile label when shorter than `label`. */
  shortLabel: string;
  members: FunktionaereMember[];
};

export type HomeFunktionaereGroups = {
  board: readonly FunktionaereMember[];
  trainers: readonly FunktionaereMember[];
  officials: readonly FunktionaereMember[];
};

/** Deduplicated union of board ∪ trainers ∪ officials (first occurrence wins). */
export function unionFunktionaereMembers({
  board,
  trainers,
  officials,
}: HomeFunktionaereGroups): FunktionaereMember[] {
  const byId = new Map<string, FunktionaereMember>();
  for (const member of [...board, ...trainers, ...officials]) {
    if (!byId.has(member.id)) {
      byId.set(member.id, member);
    }
  }
  return [...byId.values()];
}

/**
 * Role line for the "Alle" tab: roleTitle and "Trainer" when applicable,
 * joined with " · " (no duplicate "Trainer").
 */
export function formatAlleRoleLine(
  member: Pick<FunktionaereMember, "roleTitle">,
  isTrainer: boolean,
): string | undefined {
  const parts: string[] = [];
  const roleTitle = member.roleTitle?.trim();
  if (roleTitle) {
    parts.push(roleTitle);
  }
  if (isTrainer && roleTitle?.toLowerCase() !== "trainer") {
    parts.push("Trainer");
  }
  return parts.length > 0 ? parts.join(" · ") : undefined;
}

export function roleLineForTab(
  tabId: FunktionaereTabId,
  member: Pick<FunktionaereMember, "roleTitle">,
  isTrainer: boolean,
): string | undefined {
  if (tabId === "trainer") {
    return undefined;
  }
  if (tabId === "alle") {
    return formatAlleRoleLine(member, isTrainer);
  }
  const roleTitle = member.roleTitle?.trim();
  return roleTitle || undefined;
}

/**
 * Build visible tabs in order: Alle, Vorstand, Trainer & Betreuer, Sonstige.
 * Omits empty non-Alle tabs. Member order is a daily seeded shuffle of the
 * Alle union; other tabs preserve that relative order.
 */
export function buildFunktionaereTabs(
  groups: HomeFunktionaereGroups,
  shuffleSeed: string = DEFAULT_SHUFFLE_SEED,
): FunktionaereTab[] {
  const trainerIds = new Set(groups.trainers.map((member) => member.id));
  const boardIds = new Set(groups.board.map((member) => member.id));
  const officialIds = new Set(groups.officials.map((member) => member.id));

  const shuffledAlle = seededShuffle(
    unionFunktionaereMembers(groups),
    shuffleSeed,
  );

  const tabs: FunktionaereTab[] = [
    {
      id: "alle",
      label: "Alle",
      shortLabel: "Alle",
      members: shuffledAlle,
    },
    {
      id: "vorstand",
      label: "Vorstand",
      shortLabel: "Vorstand",
      members: shuffledAlle.filter((member) => boardIds.has(member.id)),
    },
    {
      id: "trainer",
      label: "Trainer & Betreuer",
      shortLabel: "Trainer",
      members: shuffledAlle.filter((member) => trainerIds.has(member.id)),
    },
    {
      id: "sonstige",
      label: "Sonstige",
      shortLabel: "Sonstige",
      members: shuffledAlle.filter((member) => officialIds.has(member.id)),
    },
  ];

  return tabs.filter((tab) => tab.id === "alle" || tab.members.length > 0);
}

export function isTrainerMember(
  member: Pick<FunktionaereMember, "id">,
  trainers: readonly Pick<FunktionaereMember, "id">[],
): boolean {
  return trainers.some((trainer) => trainer.id === member.id);
}
