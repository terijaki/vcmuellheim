import { beforeEach, describe, expect, it, vi } from "bun:test";

const { mockListPublished, mockPut } = vi.hoisted(() => ({
  mockListPublished: vi.fn(),
  mockPut: vi.fn(),
}));

vi.mock("@/lib/db/repositories/news-repository", () => ({
  newsRepository: {
    listPublished: (...args: unknown[]) => mockListPublished(...args),
  },
}));

vi.mock("@/lib/db/repositories/content-entities-repository", () => ({
  eventRepository: { listAll: vi.fn() },
  publicSnapshotRepository: {
    put: (...args: unknown[]) => mockPut(...args),
    get: vi.fn(),
  },
  sponsorRepository: { listAll: vi.fn() },
}));

vi.mock("@/lib/db/repositories/member-repository", () => ({
  memberRepository: { listAll: vi.fn() },
}));

vi.mock("@/lib/db/repositories/team-repository", () => ({
  teamRepository: { listAll: vi.fn() },
}));

import type { News } from "@/lib/db/types";

function article(id: string, createdAt: string): News {
  return {
    id,
    type: "article",
    title: `Title ${id}`,
    slug: `slug-${id}`,
    content: "<p>x</p>",
    status: "published",
    createdAt,
    updatedAt: createdAt,
  };
}

describe("rebuildLatestNews GSI race", () => {
  beforeEach(() => {
    mockListPublished.mockReset();
    mockPut.mockReset();
    mockPut.mockResolvedValue(undefined);
  });

  it("includes a just-published article even when the first GSI query omits it", async () => {
    const older = article(
      "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      "2026-03-01T00:00:00.000Z",
    );
    const mid = article(
      "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      "2026-03-10T00:00:00.000Z",
    );
    const justPublished = article(
      "d172d0f2-ef36-4bf5-99f6-924ebd64fd0f",
      "2026-03-16T12:00:00.000Z",
    );

    mockListPublished.mockResolvedValue({ items: [mid, older] });

    const { rebuildLatestNews } = await import("./public-snapshots");
    const payload = await rebuildLatestNews(justPublished);

    expect(payload.items.map((item) => item.id)).toEqual([
      justPublished.id,
      mid.id,
      older.id,
    ]);
    expect(mockPut).toHaveBeenCalledWith(
      "news",
      expect.objectContaining({
        items: expect.arrayContaining([
          expect.objectContaining({
            id: justPublished.id,
            title: justPublished.title,
          }),
        ]),
      }),
    );
  });
});
