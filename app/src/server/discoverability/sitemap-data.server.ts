import type { PaginationCursor } from "@/lib/db/types";
import { handleGetPublishedNews } from "../functions/news.server";
import { handleGetUpcomingEvents } from "../functions/events.server";
import { handleListTeams } from "../functions/teams.server";
import {
  STATIC_SITEMAP_PATHS,
  type SitemapUrlEntry,
} from "@webapp/utils/sitemap-xml";

async function listAllPublishedNewsIds(): Promise<
  Array<{ id: string; updatedAt: string }>
> {
  const results: Array<{ id: string; updatedAt: string }> = [];
  let cursor: PaginationCursor | undefined;
  do {
    const page = await handleGetPublishedNews({ limit: 100, cursor });
    for (const item of page.items) {
      if (item.status === "published") {
        results.push({ id: item.id, updatedAt: item.updatedAt });
      }
    }
    cursor = page.lastEvaluatedKey;
  } while (cursor);
  return results;
}

export async function collectSitemapEntries(): Promise<SitemapUrlEntry[]> {
  const entries: SitemapUrlEntry[] = STATIC_SITEMAP_PATHS.map((path) => ({
    path,
  }));

  try {
    const teams = await handleListTeams();
    for (const team of teams.items) {
      entries.push({
        path: `/teams/${team.slug}`,
        lastmod: team.updatedAt,
      });
    }
  } catch (error) {
    console.error("sitemap: failed to load teams", error);
  }

  try {
    const newsArticles = await listAllPublishedNewsIds();
    for (const article of newsArticles) {
      entries.push({
        path: `/news/${article.id}`,
        lastmod: article.updatedAt,
      });
    }
  } catch (error) {
    console.error("sitemap: failed to load news", error);
  }

  try {
    const events = await handleGetUpcomingEvents({ limit: 100 });
    for (const event of events.items) {
      entries.push({
        path: `/termine/${event.id}`,
        lastmod: event.updatedAt,
      });
    }
  } catch (error) {
    console.error("sitemap: failed to load events", error);
  }

  return entries;
}
