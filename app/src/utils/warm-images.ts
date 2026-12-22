/** Deduplicate non-empty logo URLs for Tabelle intent/client preload. */
export function selectUniqueLogoUrls(
  logoUrls: readonly (string | null | undefined)[],
): string[] {
  const seen = new Set<string>();
  const urls: string[] = [];
  for (const logoUrl of logoUrls) {
    if (typeof logoUrl !== "string" || logoUrl.length === 0) continue;
    if (seen.has(logoUrl)) continue;
    seen.add(logoUrl);
    urls.push(logoUrl);
  }
  return urls;
}

type RankingWithLogos = {
  teams?: ReadonlyArray<{ logoUrl?: string | null }> | null;
};

/** Flatten logo URLs from every league ranking payload. */
export function selectRankingLogoUrls(
  rankingsByLeagueUuid: Readonly<Record<string, RankingWithLogos | undefined>>,
): string[] {
  const logoUrls: Array<string | null | undefined> = [];
  for (const ranking of Object.values(rankingsByLeagueUuid)) {
    for (const team of ranking?.teams ?? []) {
      logoUrls.push(team.logoUrl);
    }
  }
  return selectUniqueLogoUrls(logoUrls);
}

/** Browser-only image cache warm. No-op during SSR / when Image is unavailable. */
export function warmImageUrls(urls: readonly string[]): void {
  if (typeof Image === "undefined") return;
  for (const url of urls) {
    const image = new Image();
    image.src = url;
  }
}
