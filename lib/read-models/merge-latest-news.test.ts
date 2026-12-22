import { describe, expect, it } from "bun:test";
import type { News } from "@/lib/db/types";
import {
  LATEST_NEWS_SNAPSHOT_COUNT,
  mergeKnownArticleIntoLatestNews,
} from "./merge-latest-news";

function article(
  id: string,
  createdAt: string,
  status: News["status"] = "published",
): News {
  return {
    id,
    type: "article",
    title: `Title ${id}`,
    slug: `slug-${id}`,
    content: "<p>x</p>",
    status,
    createdAt,
    updatedAt: createdAt,
  };
}

describe("mergeKnownArticleIntoLatestNews", () => {
  it("inserts a just-published article omitted from the GSI page and sorts by createdAt", () => {
    const older = article(
      "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      "2026-03-01T00:00:00.000Z",
    );
    const mid = article(
      "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      "2026-03-10T00:00:00.000Z",
    );
    const justPublished = article(
      "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
      "2026-03-16T12:00:00.000Z",
    );

    const merged = mergeKnownArticleIntoLatestNews([mid, older], justPublished);

    expect(merged.map((item) => item.id)).toEqual([
      justPublished.id,
      mid.id,
      older.id,
    ]);
  });

  it("replaces an existing GSI row with the known published article", () => {
    const stale = article(
      "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      "2026-03-01T00:00:00.000Z",
    );
    const updated = {
      ...stale,
      title: "Updated title",
      updatedAt: "2026-03-16T12:00:00.000Z",
    };

    const merged = mergeKnownArticleIntoLatestNews([stale], updated);

    expect(merged).toHaveLength(1);
    expect(merged[0]?.title).toBe("Updated title");
  });

  it("drops a known article that is no longer published", () => {
    const kept = article(
      "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      "2026-03-10T00:00:00.000Z",
    );
    const archived = article(
      "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      "2026-03-16T00:00:00.000Z",
      "archived",
    );
    const staleOnGsi = article(archived.id, archived.createdAt);

    const merged = mergeKnownArticleIntoLatestNews(
      [staleOnGsi, kept],
      archived,
    );

    expect(merged.map((item) => item.id)).toEqual([kept.id]);
  });

  it("truncates to the homepage snapshot limit after merge", () => {
    const gsiItems = Array.from(
      { length: LATEST_NEWS_SNAPSHOT_COUNT },
      (_, index) =>
        article(
          `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`,
          `2026-03-${String(index + 1).padStart(2, "0")}T00:00:00.000Z`,
        ),
    );
    const newest = article(
      "ffffffff-ffff-4fff-8fff-ffffffffffff",
      "2026-03-20T00:00:00.000Z",
    );

    const merged = mergeKnownArticleIntoLatestNews(gsiItems, newest);

    expect(merged).toHaveLength(LATEST_NEWS_SNAPSHOT_COUNT);
    expect(merged[0]?.id).toBe(newest.id);
    expect(merged.some((item) => item.id === gsiItems[0]?.id)).toBe(false);
  });
});
