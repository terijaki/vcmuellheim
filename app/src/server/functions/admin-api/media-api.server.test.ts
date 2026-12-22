import { beforeEach, describe, expect, it, vi } from "bun:test";

const { mockAuthenticate, mockPresign, mockProcessImage } = vi.hoisted(() => ({
  mockAuthenticate: vi.fn(),
  mockPresign: vi.fn(),
  mockProcessImage: vi.fn(),
}));

vi.mock("../../api-keys.server", () => ({
  authenticateApiKey: (...args: unknown[]) => mockAuthenticate(...args),
}));

vi.mock("../upload.server", () => ({
  handleGetPresignedUrl: (...args: unknown[]) => mockPresign(...args),
  handleProcessMediaImage: (...args: unknown[]) => mockProcessImage(...args),
}));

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

describe("admin CMS media HTTP API", () => {
  beforeEach(() => {
    mockAuthenticate.mockReset();
    mockPresign.mockReset();
    mockProcessImage.mockReset();
    mockAuthenticate.mockResolvedValue({
      ok: true,
      apiKey: { id: "key" },
      memberId: "member",
    });
  });

  it("returns 401 for upload-url without a key", async () => {
    mockAuthenticate.mockResolvedValue({
      ok: false,
      status: 401,
      code: "unauthorized",
      reason: "missing_token",
      message: "Authorization header with Bearer API key is required",
    });
    const { mediaUploadUrlApi } = await import("./media.server");
    const response = await mediaUploadUrlApi(
      request("/api/admin/media/upload-url", "POST", {
        filename: "a.jpg",
        contentType: "image/jpeg",
      }),
    );
    expect(response.status).toBe(401);
    expect(mockPresign).not.toHaveBeenCalled();
  });

  it("returns presigned upload URL for default news folder", async () => {
    mockPresign.mockResolvedValue({
      uploadUrl: "https://s3.example/upload",
      key: "news/abc.jpg",
      bucket: "media",
    });
    const { mediaUploadUrlApi } = await import("./media.server");
    const response = await mediaUploadUrlApi(
      request(
        "/api/admin/media/upload-url",
        "POST",
        { filename: "photo.jpg", contentType: "image/jpeg" },
        "Bearer token",
      ),
    );

    expect(response.status).toBe(200);
    expect(mockAuthenticate).toHaveBeenCalledWith(
      "Bearer token",
      "news",
      undefined,
    );
    expect(mockPresign).toHaveBeenCalledWith({
      filename: "photo.jpg",
      contentType: "image/jpeg",
      folder: "news",
    });
  });

  it("returns presigned upload URL for teams folder", async () => {
    mockPresign.mockResolvedValue({
      uploadUrl: "https://s3.example/upload",
      key: "teams/abc.jpg",
      bucket: "media",
    });
    const { mediaUploadUrlApi } = await import("./media.server");
    const response = await mediaUploadUrlApi(
      request(
        "/api/admin/media/upload-url",
        "POST",
        { filename: "photo.jpg", contentType: "image/jpeg", folder: "teams" },
        "Bearer token",
      ),
    );

    expect(response.status).toBe(200);
    expect(mockAuthenticate).toHaveBeenCalledWith(
      "Bearer token",
      "teams",
      undefined,
    );
    expect(mockPresign).toHaveBeenCalledWith(
      expect.objectContaining({ folder: "teams" }),
    );
  });

  it("rejects upload-url with invalid folder", async () => {
    const { mediaUploadUrlApi } = await import("./media.server");
    const response = await mediaUploadUrlApi(
      request(
        "/api/admin/media/upload-url",
        "POST",
        { filename: "a.jpg", contentType: "image/jpeg", folder: "members" },
        "Bearer token",
      ),
    );
    expect(response.status).toBe(400);
    expect(mockPresign).not.toHaveBeenCalled();
  });

  it("rejects teams upload when key has only news scope", async () => {
    mockAuthenticate.mockResolvedValue({
      ok: false,
      status: 403,
      code: "forbidden",
      reason: "wrong_scope",
      message:
        'API key scopes [news] do not allow this action (required: "teams")',
    });
    const { mediaUploadUrlApi } = await import("./media.server");
    const response = await mediaUploadUrlApi(
      request(
        "/api/admin/media/upload-url",
        "POST",
        { filename: "a.jpg", contentType: "image/jpeg", folder: "teams" },
        "Bearer token",
      ),
    );
    expect(response.status).toBe(403);
    expect(mockPresign).not.toHaveBeenCalled();
  });

  it("processes a news gallery key with news scope", async () => {
    mockProcessImage.mockResolvedValue(undefined);
    const { mediaProcessApi } = await import("./media.server");
    const response = await mediaProcessApi(
      request(
        "/api/admin/media/process",
        "POST",
        { s3Key: "news/abc.jpg" },
        "Bearer token",
      ),
    );

    expect(response.status).toBe(200);
    expect(mockAuthenticate).toHaveBeenCalledWith(
      "Bearer token",
      "news",
      undefined,
    );
    expect(mockProcessImage).toHaveBeenCalledWith("news/abc.jpg");
  });

  it("processes a teams key with teams scope", async () => {
    mockProcessImage.mockResolvedValue(undefined);
    const { mediaProcessApi } = await import("./media.server");
    const response = await mediaProcessApi(
      request(
        "/api/admin/media/process",
        "POST",
        { s3Key: "teams/logo.jpg" },
        "Bearer token",
      ),
    );

    expect(response.status).toBe(200);
    expect(mockAuthenticate).toHaveBeenCalledWith(
      "Bearer token",
      "teams",
      undefined,
    );
    expect(mockProcessImage).toHaveBeenCalledWith("teams/logo.jpg");
  });

  it("rejects process for keys outside news/ and teams/", async () => {
    const { mediaProcessApi } = await import("./media.server");
    const response = await mediaProcessApi(
      request(
        "/api/admin/media/process",
        "POST",
        { s3Key: "members/logo.jpg" },
        "Bearer token",
      ),
    );

    expect(response.status).toBe(400);
    expect(mockAuthenticate).not.toHaveBeenCalled();
    expect(mockProcessImage).not.toHaveBeenCalled();
  });

  it("rejects process when scope does not match key prefix", async () => {
    mockAuthenticate.mockResolvedValue({
      ok: false,
      status: 403,
      code: "forbidden",
      reason: "wrong_scope",
      message:
        'API key scopes [news] do not allow this action (required: "teams")',
    });
    const { mediaProcessApi } = await import("./media.server");
    const response = await mediaProcessApi(
      request(
        "/api/admin/media/process",
        "POST",
        { s3Key: "teams/logo.jpg" },
        "Bearer token",
      ),
    );

    expect(response.status).toBe(403);
    expect(mockProcessImage).not.toHaveBeenCalled();
  });
});
