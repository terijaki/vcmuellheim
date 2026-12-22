import { beforeEach, describe, expect, it, vi } from "bun:test";
import { mergeEntityPatch } from "@/lib/db/repositories/dynamo-helpers";

const { mockGetById, mockUpdate, mockRebuildUpcomingEvents } = vi.hoisted(
  () => ({
    mockGetById: vi.fn(),
    mockUpdate: vi.fn(),
    mockRebuildUpcomingEvents: vi.fn(),
  }),
);

vi.mock("@/lib/db/repositories/content-entities-repository", () => ({
  eventRepository: {
    getById: mockGetById,
    update: mockUpdate,
    listAll: vi.fn(),
    create: vi.fn(),
    delete: vi.fn(),
  },
}));

vi.mock("@/lib/read-models/public-snapshots", () => ({
  rebuildUpcomingEvents: mockRebuildUpcomingEvents,
}));

const eventId = "22222222-2222-4222-8222-222222222222";

const storedEvent = {
  id: eventId,
  type: "event" as const,
  title: "Training",
  description: "Bring shoes",
  startDate: "2026-06-01T10:00:00.000Z",
  location: "Halle",
  variant: "special",
  ttl: 1_700_000_000,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

describe("handleUpdateEvent nullable fields", () => {
  beforeEach(() => {
    mockGetById.mockReset();
    mockUpdate.mockReset();
    mockRebuildUpcomingEvents.mockReset();
    mockGetById.mockResolvedValue(storedEvent);
    mockRebuildUpcomingEvents.mockResolvedValue({ items: [] });
    mockUpdate.mockImplementation(
      async (_id: string, patch: Record<string, unknown>) =>
        mergeEntityPatch(storedEvent, patch, eventId),
    );
  });

  it("clears optional strings when the client sends null", async () => {
    const { handleUpdateEvent } = await import("./events.server");
    const updated = await handleUpdateEvent(eventId, {
      description: null,
      location: null,
      variant: null,
    });

    expect(mockUpdate).toHaveBeenCalledTimes(1);
    const patch = mockUpdate.mock.calls[0]?.[1] as Record<string, unknown>;
    expect(patch.description).toBeUndefined();
    expect(patch.location).toBeUndefined();
    expect(patch.variant).toBeUndefined();
    expect(updated.description).toBeUndefined();
    expect(updated).not.toHaveProperty("description");
    expect(updated).not.toHaveProperty("location");
    expect(updated).not.toHaveProperty("variant");
  });
});
