import type { News } from "@/lib/db/types";

/** Homepage keeps a few extra articles so the 3-month rule can still drop the tail. */
export const LATEST_NEWS_SNAPSHOT_COUNT = 8;

/**
 * Merge a just-written news article into a GSI page so homepage snapshots
 * stay correct when the published GSI is briefly eventually consistent.
 *
 * - published known article → insert or replace by id
 * - non-published known article → drop by id (covers archive/draft/delete)
 * - sort by createdAt descending (same key as the published news GSI)
 * - truncate to the homepage snapshot limit
 */
export function mergeKnownArticleIntoLatestNews(
  gsiItems: readonly News[],
  knownArticle?: News | null,
  limit: number = LATEST_NEWS_SNAPSHOT_COUNT,
): News[] {
  const byId = new Map<string, News>();

  for (const item of gsiItems) {
    if (item.status === "published") {
      byId.set(item.id, item);
    }
  }

  if (knownArticle) {
    if (knownArticle.status === "published") {
      byId.set(knownArticle.id, knownArticle);
    } else {
      byId.delete(knownArticle.id);
    }
  }

  return [...byId.values()]
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt))
    .slice(0, limit);
}
