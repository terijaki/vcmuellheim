import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

const { mockGetById, mockUpdate, mockRebuildUpcomingEvents } = vi.hoisted(() => ({
  mockGetById: vi.fn(),
  mockUpdate: vi.fn(),
  mockRebuildUpcomingEvents: vi.fn(),
}));

vi.mock("@/lib/db/repositories/team-repository", () => ({
  teamRepository: {
    getById: mockGetById,
    update: mockUpdate,
    listAll: vi.fn(),
    getBySlug: vi.fn(),
    create: vi.fn(),
    delete: vi.fn(),
  },
}));

vi.mock("@/lib/read-models/public-snapshots", () => ({
  rebuildUpcomingEvents: mockRebuildUpcomingEvents,
}));

const teamId = "11111111-1111-4111-8111-111111111111";

const storedTeam = {
  id: teamId,
  type: "team" as const,
  name: "Damen 1",
  slug: "damen-1",
  gender: "female" as const,
  league: "Oberliga",
  isYouth: false,
  experienceLevels: ["league"] as ["league"],
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

describe("handleUpdateTeam experienceLevels", () => {
  beforeEach(() => {
    mockGetById.mockReset();
    mockUpdate.mockReset();
    mockRebuildUpcomingEvents.mockReset();
    mockGetById.mockResolvedValue(storedTeam);
    mockRebuildUpcomingEvents.mockResolvedValue({ items: [] });
    mockUpdate.mockImplementation(async (_id: string, patch: Record<string, unknown>) => {
      const next: Record<string, unknown> = { ...storedTeam, ...patch };
      if (patch.experienceLevels === undefined) {
        delete next.experienceLevels;
      }
      return next;
    });
  });

  it("clears stored experienceLevels when the CMS sends null", async () => {
    const { handleUpdateTeam } = await import("./teams.server");
    const updated = await handleUpdateTeam(teamId, { experienceLevels: null });

    expect(mockUpdate).toHaveBeenCalledTimes(1);
    const patch = mockUpdate.mock.calls[0]?.[1] as Record<string, unknown>;
    expect(patch).toHaveProperty("experienceLevels", undefined);
    expect(updated.experienceLevels).toBeUndefined();
    expect(updated).not.toHaveProperty("experienceLevels");
  });

  it("clears stored experienceLevels when the CMS sends an empty array", async () => {
    const { handleUpdateTeam } = await import("./teams.server");
    const updated = await handleUpdateTeam(teamId, { experienceLevels: [] });

    const patch = mockUpdate.mock.calls[0]?.[1] as Record<string, unknown>;
    expect(patch).toHaveProperty("experienceLevels", undefined);
    expect(updated).not.toHaveProperty("experienceLevels");
  });
});
