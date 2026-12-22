import { describe, expect, it } from "bun:test";
import { buildAdminCmsOpenApiDocument } from "./admin-cms-openapi";

describe("admin CMS OpenAPI document", () => {
  it("describes CMS endpoints and uses the request origin as server URL", () => {
    const doc = buildAdminCmsOpenApiDocument("https://dev.new.vcmuellheim.de");

    expect(doc.openapi).toBe("3.1.0");
    expect(doc.servers[0]?.url).toBe("https://dev.new.vcmuellheim.de");
    expect(doc.paths["/api/admin/news"]).toBeDefined();
    const newsById = doc.paths["/api/admin/news/{id}"] as {
      patch?: unknown;
      delete?: unknown;
    };
    expect(newsById.patch).toBeDefined();
    expect(newsById.delete).toBeDefined();
    expect(doc.paths["/api/admin/news/{id}/publish"]).toBeDefined();
    expect(doc.paths["/api/admin/media/upload-url"]).toBeDefined();
    expect(doc.paths["/api/admin/media/process"]).toBeDefined();
    const events = doc.paths["/api/admin/events"] as {
      get?: unknown;
      post?: unknown;
    };
    expect(events.get).toBeDefined();
    expect(events.post).toBeDefined();
    const eventById = doc.paths["/api/admin/events/{id}"] as {
      get?: unknown;
      patch?: unknown;
      delete?: unknown;
    };
    expect(eventById.get).toBeDefined();
    expect(eventById.patch).toBeDefined();
    expect(eventById.delete).toBeDefined();
    const teams = doc.paths["/api/admin/teams"] as {
      get?: unknown;
      post?: unknown;
    };
    expect(teams.get).toBeDefined();
    expect(teams.post).toBeDefined();
    const teamById = doc.paths["/api/admin/teams/{id}"] as {
      get?: unknown;
      patch?: unknown;
      delete?: unknown;
    };
    expect(teamById.get).toBeDefined();
    expect(teamById.patch).toBeDefined();
    expect(teamById.delete).toBeDefined();
    const volunteerEvents = doc.paths["/api/admin/volunteer-events"] as {
      get?: unknown;
      post?: unknown;
    };
    expect(volunteerEvents.get).toBeDefined();
    expect(volunteerEvents.post).toBeDefined();
    const volunteerEventById = doc.paths[
      "/api/admin/volunteer-events/{id}"
    ] as {
      get?: unknown;
      patch?: unknown;
    };
    expect(volunteerEventById.get).toBeDefined();
    expect(volunteerEventById.patch).toBeDefined();
    expect(
      doc.paths["/api/admin/volunteer-events/{id}/registrations"],
    ).toBeDefined();
    const bus = doc.paths["/api/admin/bus"] as {
      get?: unknown;
      post?: unknown;
    };
    expect(bus.get).toBeDefined();
    expect(bus.post).toBeDefined();
    const busById = doc.paths["/api/admin/bus/{id}"] as {
      get?: unknown;
      patch?: unknown;
      delete?: unknown;
    };
    expect(busById.get).toBeDefined();
    expect(busById.patch).toBeDefined();
    expect(busById.delete).toBeDefined();
    expect(doc.info.description).toContain("imageS3Keys");
    expect(doc.info.description).toContain("volunteerEvents");
    expect(doc.info.description).toContain("teams");
    expect(doc.components.schemas.CreateEventRequest).toBeDefined();
    expect(doc.components.schemas.Team).toBeDefined();
    expect(doc.components.schemas.TrainingSchedule).toBeDefined();
    const teamSchema = doc.components.schemas.Team as {
      properties?: Record<string, unknown>;
    };
    expect(teamSchema.properties?.pictureUrls).toBeDefined();
    expect(teamSchema.properties?.experienceLevels).toBeDefined();
    const uploadRequest = doc.components.schemas.MediaUploadUrlRequest as {
      properties?: Record<string, unknown>;
    };
    expect(uploadRequest.properties?.folder).toBeDefined();
    expect(doc.info.description).toContain('folder: "teams"');
    const newsArticle = doc.components.schemas.NewsArticle as {
      properties?: Record<string, unknown>;
    };
    expect(newsArticle.properties?.publicUrl).toBeDefined();
    expect(newsArticle.properties?.imageUrls).toBeDefined();
    expect(doc.components.securitySchemes.bearerApiKey).toMatchObject({
      type: "http",
      scheme: "bearer",
    });
  });
});
