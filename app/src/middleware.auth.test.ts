import { beforeEach, describe, expect, it, vi } from "bun:test";

const { mockGetSession } = vi.hoisted(() => ({
  mockGetSession: vi.fn(),
}));

vi.mock("./auth/auth-server-config", () => ({
  getAuth: () => ({
    api: {
      getSession: mockGetSession,
    },
  }),
}));

describe("requireValidSession", () => {
  beforeEach(() => {
    mockGetSession.mockReset();
  });

  it("rejects unauthenticated callers used by protected server functions", async () => {
    mockGetSession.mockResolvedValue(null);
    const { requireValidSession } = await import("./middleware");

    await expect(
      requireValidSession(new Request("http://localhost")),
    ).rejects.toThrow("Unauthorized: valid session required");
  });

  it("rejects sessions without an Admin or Moderator role", async () => {
    mockGetSession.mockResolvedValue({
      user: { id: "u1", email: "user@example.com" },
    });
    const { requireValidSession } = await import("./middleware");

    await expect(
      requireValidSession(new Request("http://localhost")),
    ).rejects.toThrow("Unauthorized: valid session required");
  });

  it("returns session context for a signed-in Moderator", async () => {
    mockGetSession.mockResolvedValue({
      user: { id: "u1", email: "mod@example.com", authRole: "Moderator" },
    });
    const { requireValidSession } = await import("./middleware");

    await expect(
      requireValidSession(new Request("http://localhost")),
    ).resolves.toEqual({
      userId: "u1",
      userEmail: "mod@example.com",
      userRole: "Moderator",
    });
  });
});
