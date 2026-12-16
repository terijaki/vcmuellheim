import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

const { mockListAll } = vi.hoisted(() => ({
  mockListAll: vi.fn(),
}));

vi.mock("@/lib/db/repositories/content-entities-repository", () => ({
  busRepository: {
    listAll: mockListAll,
    getById: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
}));

const bookingId = "11111111-1111-4111-8111-111111111111";

const fullBooking = {
  id: bookingId,
  type: "bus" as const,
  driver: "Example driver",
  comment: "Private note",
  from: "2026-06-01T08:00:00.000Z",
  to: "2026-06-01T18:00:00.000Z",
  ttl: 1_800_000_000,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

describe("handleListPublicBusAvailability", () => {
  beforeEach(() => {
    mockListAll.mockReset();
    mockListAll.mockResolvedValue([fullBooking]);
  });

  it("returns only id/from/to and never driver or comment", async () => {
    const { handleListPublicBusAvailability } = await import("./bus.server");
    const result = await handleListPublicBusAvailability();

    expect(result.items).toEqual([
      {
        id: bookingId,
        from: fullBooking.from,
        to: fullBooking.to,
      },
    ]);
    for (const item of result.items) {
      expect(item).not.toHaveProperty("driver");
      expect(item).not.toHaveProperty("comment");
      expect(Object.keys(item).sort()).toEqual(["from", "id", "to"]);
    }
  });
});

describe("handleListBus", () => {
  beforeEach(() => {
    mockListAll.mockReset();
    mockListAll.mockResolvedValue([fullBooking]);
  });

  it("returns full bookings including driver and comment for authenticated callers", async () => {
    const { handleListBus } = await import("./bus.server");
    const result = await handleListBus();

    expect(result.items[0]).toMatchObject({
      id: bookingId,
      driver: "Example driver",
      comment: "Private note",
    });
  });
});
