import { beforeEach, describe, expect, it, vi } from "bun:test";

const {
  mockAuthenticate,
  mockListTeams,
  mockGetTeam,
  mockCreateTeam,
  mockUpdateTeam,
  mockDeleteTeam,
  mockGetFileUrls,
} = vi.hoisted(() => ({
  mockAuthenticate: vi.fn(),
  mockListTeams: vi.fn(),
  mockGetTeam: vi.fn(),
  mockCreateTeam: vi.fn(),
  mockUpdateTeam: vi.fn(),
  mockDeleteTeam: vi.fn(),
  mockGetFileUrls: vi.fn(),
}));

vi.mock("../../api-keys.server", () => ({
  authenticateApiKey: (...args: unknown[]) => mockAuthenticate(...args),
}));

vi.mock("../teams.server", () => ({
  handleListTeams: (...args: unknown[]) => mockListTeams(...args),
  handleGetTeamById: (...args: unknown[]) => mockGetTeam(...args),
  handleCreateTeam: (...args: unknown[]) => mockCreateTeam(...args),
  handleUpdateTeam: (...args: unknown[]) => mockUpdateTeam(...args),
  handleDeleteTeam: (...args: unknown[]) => mockDeleteTeam(...args),
}));

vi.mock("../upload.server", () => ({
  handleGetFileUrls: (...args: unknown[]) => mockGetFileUrls(...args),
}));

const teamId = "55555555-5555-4555-8555-555555555555";
const locationId = "66666666-6666-4666-8666-666666666666";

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

describe("teams CMS HTTP API", () => {
  beforeEach(() => {
    mockAuthenticate.mockReset();
    mockListTeams.mockReset();
    mockGetTeam.mockReset();
    mockCreateTeam.mockReset();
    mockUpdateTeam.mockReset();
    mockDeleteTeam.mockReset();
    mockGetFileUrls.mockReset();
    mockGetFileUrls.mockImplementation(async (keys: string[]) =>
      keys.map((key) => `https://cdn.example/${key}`),
    );
    mockAuthenticate.mockResolvedValue({
      ok: true,
      apiKey: { id: "key" },
      memberId: "member",
    });
  });

  it("lists teams with the teams scope", async () => {
    mockListTeams.mockResolvedValue({
      items: [{ id: teamId, name: "Herren 1" }],
    });
    const { listTeamsApi } = await import("./teams.server");
    const response = await listTeamsApi(
      request("/api/admin/teams", "GET", undefined, "Bearer token"),
    );
    expect(response.status).toBe(200);
    expect(mockAuthenticate).toHaveBeenCalledWith(
      "Bearer token",
      "teams",
      undefined,
    );
    await expect(response.json()).resolves.toEqual({
      items: [{ id: teamId, name: "Herren 1", pictureUrls: [] }],
    });
  });

  it("returns 401 when listing without a key", async () => {
    mockAuthenticate.mockResolvedValue({
      ok: false,
      status: 401,
      code: "unauthorized",
      reason: "missing_token",
      message: "Authorization header with Bearer API key is required",
    });
    const { listTeamsApi } = await import("./teams.server");
    const response = await listTeamsApi(request("/api/admin/teams", "GET"));
    expect(response.status).toBe(401);
    expect(mockListTeams).not.toHaveBeenCalled();
  });

  it("rejects list when the key lacks teams scope", async () => {
    mockAuthenticate.mockResolvedValue({
      ok: false,
      status: 403,
      code: "forbidden",
      reason: "wrong_scope",
      message:
        'API key scopes [events] do not allow this action (required: "teams")',
    });
    const { listTeamsApi } = await import("./teams.server");
    const response = await listTeamsApi(
      request("/api/admin/teams", "GET", undefined, "Bearer token"),
    );
    expect(response.status).toBe(403);
    expect(mockListTeams).not.toHaveBeenCalled();
  });

  it("gets a team by id", async () => {
    const team = {
      id: teamId,
      type: "team",
      name: "Herren 1",
      slug: "herren-1",
      gender: "male",
      createdAt: "2030-01-01T00:00:00.000Z",
      updatedAt: "2030-01-01T00:00:00.000Z",
    };
    mockGetTeam.mockResolvedValue(team);
    const { getTeamApi } = await import("./teams.server");
    const response = await getTeamApi(
      request(`/api/admin/teams/${teamId}`, "GET", undefined, "Bearer token"),
      teamId,
    );
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      ...team,
      pictureUrls: [],
    });
  });

  it("includes pictureUrls when pictureS3Keys are set", async () => {
    const team = {
      id: teamId,
      type: "team",
      name: "Herren 1",
      slug: "herren-1",
      gender: "male",
      pictureS3Keys: ["teams/photo.jpg"],
      createdAt: "2030-01-01T00:00:00.000Z",
      updatedAt: "2030-01-01T00:00:00.000Z",
    };
    mockGetTeam.mockResolvedValue(team);
    const { getTeamApi } = await import("./teams.server");
    const response = await getTeamApi(
      request(`/api/admin/teams/${teamId}`, "GET", undefined, "Bearer token"),
      teamId,
    );
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      ...team,
      pictureUrls: ["https://cdn.example/teams/photo.jpg"],
    });
    expect(mockGetFileUrls).toHaveBeenCalledWith(["teams/photo.jpg"]);
  });

  it("returns 404 for a missing team", async () => {
    mockGetTeam.mockResolvedValue(null);
    const { getTeamApi } = await import("./teams.server");
    const response = await getTeamApi(
      request(`/api/admin/teams/${teamId}`, "GET", undefined, "Bearer token"),
      teamId,
    );
    expect(response.status).toBe(404);
  });

  it("creates a team with training schedules", async () => {
    const team = {
      id: teamId,
      type: "team",
      name: "Damen",
      slug: "damen",
      gender: "female",
      trainingSchedules: [
        {
          days: [2, 4],
          startTime: "19:00",
          endTime: "21:00",
          locationId,
        },
      ],
      createdAt: "2030-01-01T00:00:00.000Z",
      updatedAt: "2030-01-01T00:00:00.000Z",
    };
    mockCreateTeam.mockResolvedValue(team);
    const { createTeamApi } = await import("./teams.server");
    const response = await createTeamApi(
      request(
        "/api/admin/teams",
        "POST",
        {
          name: "Damen",
          gender: "female",
          trainingSchedules: [
            {
              days: [2, 4],
              startTime: "19:00",
              endTime: "21:00",
              locationId,
            },
          ],
        },
        "Bearer token",
      ),
    );
    expect(response.status).toBe(201);
    expect(mockCreateTeam).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "Damen",
        gender: "female",
        type: "team",
        trainingSchedules: [
          {
            days: [2, 4],
            startTime: "19:00",
            endTime: "21:00",
            locationId,
          },
        ],
      }),
    );
  });

  it("returns 400 for invalid create body", async () => {
    const { createTeamApi } = await import("./teams.server");
    const response = await createTeamApi(
      request("/api/admin/teams", "POST", { name: "" }, "Bearer token"),
    );
    expect(response.status).toBe(400);
    expect(mockCreateTeam).not.toHaveBeenCalled();
  });

  it("rejects invalid pictureS3Keys on create", async () => {
    const { createTeamApi } = await import("./teams.server");
    const response = await createTeamApi(
      request(
        "/api/admin/teams",
        "POST",
        { name: "A", gender: "mixed", pictureS3Keys: ["news/x.jpg"] },
        "Bearer token",
      ),
    );
    expect(response.status).toBe(400);
    expect(mockCreateTeam).not.toHaveBeenCalled();
  });

  it("updates training schedules on patch", async () => {
    const schedules = [
      {
        days: [1],
        startTime: "18:00",
        endTime: "20:00",
        locationId,
      },
    ];
    mockGetTeam.mockResolvedValue({ id: teamId, name: "Old", gender: "mixed" });
    mockUpdateTeam.mockResolvedValue({
      id: teamId,
      trainingSchedules: schedules,
    });
    const { updateTeamApi } = await import("./teams.server");
    const response = await updateTeamApi(
      request(
        `/api/admin/teams/${teamId}`,
        "PATCH",
        { trainingSchedules: schedules },
        "Bearer token",
      ),
      teamId,
    );
    expect(response.status).toBe(200);
    expect(mockUpdateTeam).toHaveBeenCalledWith(teamId, {
      trainingSchedules: schedules,
    });
  });

  it("rejects empty team updates", async () => {
    const { updateTeamApi } = await import("./teams.server");
    const response = await updateTeamApi(
      request(`/api/admin/teams/${teamId}`, "PATCH", {}, "Bearer token"),
      teamId,
    );
    expect(response.status).toBe(400);
    expect(mockUpdateTeam).not.toHaveBeenCalled();
  });

  it("deletes a team", async () => {
    mockGetTeam.mockResolvedValue({ id: teamId });
    mockDeleteTeam.mockResolvedValue({ success: true });
    const { deleteTeamApi } = await import("./teams.server");
    const response = await deleteTeamApi(
      request(
        `/api/admin/teams/${teamId}`,
        "DELETE",
        undefined,
        "Bearer token",
      ),
      teamId,
    );
    expect(response.status).toBe(200);
    expect(mockDeleteTeam).toHaveBeenCalledWith(teamId);
  });
});
