import { beforeEach, describe, expect, it, vi } from "bun:test";

const {
  mockAuthenticate,
  mockListEvents,
  mockGetEvent,
  mockCreateEvent,
  mockUpdateEvent,
  mockDeleteEvent,
} = vi.hoisted(() => ({
  mockAuthenticate: vi.fn(),
  mockListEvents: vi.fn(),
  mockGetEvent: vi.fn(),
  mockCreateEvent: vi.fn(),
  mockUpdateEvent: vi.fn(),
  mockDeleteEvent: vi.fn(),
}));

vi.mock("../../api-keys.server", () => ({
  authenticateApiKey: (...args: unknown[]) => mockAuthenticate(...args),
}));

vi.mock("../events.server", () => ({
  handleListAllEvents: (...args: unknown[]) => mockListEvents(...args),
  handleGetEventById: (...args: unknown[]) => mockGetEvent(...args),
  handleCreateEvent: (...args: unknown[]) => mockCreateEvent(...args),
  handleUpdateEvent: (...args: unknown[]) => mockUpdateEvent(...args),
  handleDeleteEvent: (...args: unknown[]) => mockDeleteEvent(...args),
}));

const eventId = "11111111-1111-4111-8111-111111111111";

function request(
  path: string,
  method: string,
  body?: unknown,
  authorization?: string,
) {
  return new Request(`https://vcmuellheim.de${path}`, {
    method,
    headers: {
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      ...(authorization ? { Authorization: authorization } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

describe("events CMS HTTP API (write)", () => {
  beforeEach(() => {
    mockAuthenticate.mockReset();
    mockListEvents.mockReset();
    mockGetEvent.mockReset();
    mockCreateEvent.mockReset();
    mockUpdateEvent.mockReset();
    mockDeleteEvent.mockReset();
    mockAuthenticate.mockResolvedValue({
      ok: true,
      apiKey: { id: "key" },
      memberId: "member",
    });
  });

  it("returns 401 when creating without a key", async () => {
    mockAuthenticate.mockResolvedValue({
      ok: false,
      status: 401,
      code: "unauthorized",
      reason: "missing_token",
      message: "Authorization header with Bearer API key is required",
    });
    const { createEventApi } = await import("./events.server");
    const response = await createEventApi(
      request("/api/admin/events", "POST", {
        title: "x",
        startDate: "2030-01-01T10:00:00.000Z",
      }),
    );
    expect(response.status).toBe(401);
    expect(mockCreateEvent).not.toHaveBeenCalled();
  });

  it("rejects create when the key lacks events scope", async () => {
    mockAuthenticate.mockResolvedValue({
      ok: false,
      status: 403,
      code: "forbidden",
      reason: "wrong_scope",
      message:
        'API key scopes [bus] do not allow this action (required: "events")',
    });
    const { createEventApi } = await import("./events.server");
    const response = await createEventApi(
      request(
        "/api/admin/events",
        "POST",
        { title: "Training", startDate: "2030-01-01T10:00:00.000Z" },
        "Bearer token",
      ),
    );
    expect(response.status).toBe(403);
    expect(mockAuthenticate).toHaveBeenCalledWith(
      "Bearer token",
      "events",
      undefined,
    );
    expect(mockCreateEvent).not.toHaveBeenCalled();
  });

  it("creates an event with the events scope", async () => {
    const event = {
      id: eventId,
      type: "event",
      title: "Training",
      startDate: "2030-01-01T10:00:00.000Z",
      createdAt: "2030-01-01T00:00:00.000Z",
      updatedAt: "2030-01-01T00:00:00.000Z",
      ttl: 1,
    };
    mockCreateEvent.mockResolvedValue(event);
    const { createEventApi } = await import("./events.server");
    const response = await createEventApi(
      request(
        "/api/admin/events",
        "POST",
        { title: "Training", startDate: "2030-01-01T10:00:00.000Z" },
        "Bearer token",
      ),
    );
    expect(response.status).toBe(201);
    expect(mockCreateEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Training",
        startDate: "2030-01-01T10:00:00.000Z",
        type: "event",
      }),
    );
    await expect(response.json()).resolves.toEqual(event);
  });

  it("returns 400 for invalid create body", async () => {
    const { createEventApi } = await import("./events.server");
    const response = await createEventApi(
      request("/api/admin/events", "POST", { title: "" }, "Bearer token"),
    );
    expect(response.status).toBe(400);
    expect(mockCreateEvent).not.toHaveBeenCalled();
  });

  it("updates an event", async () => {
    const updated = {
      id: eventId,
      type: "event",
      title: "Updated",
      startDate: "2030-01-01T10:00:00.000Z",
      createdAt: "2030-01-01T00:00:00.000Z",
      updatedAt: "2030-01-02T00:00:00.000Z",
      ttl: 1,
    };
    mockGetEvent.mockResolvedValue({ id: eventId, title: "Old" });
    mockUpdateEvent.mockResolvedValue(updated);
    const { updateEventApi } = await import("./events.server");
    const response = await updateEventApi(
      request(
        `/api/admin/events/${eventId}`,
        "PATCH",
        { title: "Updated" },
        "Bearer token",
      ),
      eventId,
    );
    expect(response.status).toBe(200);
    expect(mockAuthenticate).toHaveBeenCalledWith(
      "Bearer token",
      "events",
      undefined,
    );
    expect(mockUpdateEvent).toHaveBeenCalledWith(eventId, { title: "Updated" });
  });

  it("rejects empty event updates", async () => {
    const { updateEventApi } = await import("./events.server");
    const response = await updateEventApi(
      request(`/api/admin/events/${eventId}`, "PATCH", {}, "Bearer token"),
      eventId,
    );
    expect(response.status).toBe(400);
    expect(mockUpdateEvent).not.toHaveBeenCalled();
  });

  it("returns 404 when updating a missing event", async () => {
    mockGetEvent.mockResolvedValue(null);
    const { updateEventApi } = await import("./events.server");
    const response = await updateEventApi(
      request(
        `/api/admin/events/${eventId}`,
        "PATCH",
        { title: "x" },
        "Bearer token",
      ),
      eventId,
    );
    expect(response.status).toBe(404);
    expect(mockUpdateEvent).not.toHaveBeenCalled();
  });

  it("deletes an event", async () => {
    mockGetEvent.mockResolvedValue({ id: eventId });
    mockDeleteEvent.mockResolvedValue({ success: true });
    const { deleteEventApi } = await import("./events.server");
    const response = await deleteEventApi(
      request(
        `/api/admin/events/${eventId}`,
        "DELETE",
        undefined,
        "Bearer token",
      ),
      eventId,
    );
    expect(response.status).toBe(200);
    expect(mockDeleteEvent).toHaveBeenCalledWith(eventId);
  });

  it("returns 404 for invalid event id on get", async () => {
    const { getEventApi } = await import("./events.server");
    const response = await getEventApi(
      request("/api/admin/events/not-a-uuid", "GET", undefined, "Bearer token"),
      "not-a-uuid",
    );
    expect(response.status).toBe(404);
    expect(mockAuthenticate).not.toHaveBeenCalled();
  });
});
