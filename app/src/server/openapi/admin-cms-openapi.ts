/**
 * OpenAPI 3.1 description for the programmatic CMS API.
 */

export type OpenApiDocument = {
  openapi: "3.1.0";
  info: { title: string; version: string; description: string };
  servers: { url: string; description: string }[];
  paths: Record<string, unknown>;
  components: {
    securitySchemes: Record<string, unknown>;
    schemas: Record<string, unknown>;
    parameters?: Record<string, unknown>;
    responses?: Record<string, unknown>;
  };
};

export function buildAdminCmsOpenApiDocument(origin: string): OpenApiDocument {
  const serverUrl = origin.replace(/\/+$/, "");
  return {
    openapi: "3.1.0",
    info: {
      title: "VC Müllheim CMS API",
      version: "1.0.0",
      description:
        "Programmatic access to CMS content. Authenticate with a CMS API key (Bearer token) created in the admin UI. A key may grant one or more resource scopes:\n\n" +
        "- `news` — news articles and media helpers (read/write)\n" +
        "- `events` — club events (read/write)\n" +
        "- `volunteerEvents` — volunteer events (read/write)\n" +
        "- `bus` — Vereinsbus bookings (read/write)\n" +
        "- `teams` — teams and training schedules (read/write)\n\n" +
        "**News images (gallery):** Article body `content` is HTML only (no inline image upload). Gallery images are stored separately in `imageS3Keys` and shown on the public news page. " +
        "To attach images via API: (1) `POST /api/admin/media/upload-url` (default `folder` is `news`), (2) `PUT` the file to `uploadUrl` with the same `Content-Type`, " +
        "(3) `POST /api/admin/media/process` with the returned `key` (skip for SVG), (4) set `imageS3Keys` on create or PATCH. " +
        "Responses include `imageUrls` (CDN URLs, same order as keys) and `publicUrl` for the article page (works for drafts).\n\n" +
        '**Team photos:** Store S3 keys in `pictureS3Keys` (under the `teams/` prefix). Workflow: (1) `POST /api/admin/media/upload-url` with `folder: "teams"` and a `teams`-scoped API key, ' +
        "(2) `PUT` to `uploadUrl`, (3) `POST /api/admin/media/process` with the returned key, (4) set `pictureS3Keys` on team create or PATCH. " +
        "Team API responses include `pictureUrls` (CDN URLs, same order as keys). Media upload/process endpoints require the scope matching the folder or key prefix (`news` or `teams`).",
    },
    servers: [{ url: serverUrl, description: "Current deployment" }],
    paths: {
      "/api/admin/openapi.json": {
        get: {
          operationId: "getOpenApiDocument",
          summary: "OpenAPI document",
          description:
            "Machine-readable API description. Does not require authentication.",
          responses: {
            "200": {
              description: "OpenAPI 3.1 JSON document",
              content: {
                "application/json": {
                  schema: { type: "object" },
                },
              },
            },
          },
        },
      },
      "/api/admin/news": {
        get: {
          operationId: "listNews",
          summary: "List news articles",
          security: [{ bearerApiKey: [] }],
          parameters: [
            {
              name: "status",
              in: "query",
              schema: {
                type: "string",
                enum: ["draft", "published", "archived"],
              },
            },
            {
              name: "limit",
              in: "query",
              schema: { type: "integer", minimum: 1, maximum: 100 },
            },
            { name: "cursor", in: "query", schema: { type: "string" } },
          ],
          responses: {
            "200": {
              description: "Paginated news list",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/NewsListResponse" },
                },
              },
            },
            "401": { $ref: "#/components/responses/Unauthorized" },
            "403": { $ref: "#/components/responses/Forbidden" },
          },
        },
        post: {
          operationId: "createNewsDraft",
          summary: "Create a news draft",
          description:
            "Creates a news article in draft status. Do not send `status` in the body (request will be rejected); use the publish endpoint to go live.",
          security: [{ bearerApiKey: [] }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/CreateNewsRequest" },
              },
            },
          },
          responses: {
            "201": {
              description: "Draft created",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/NewsArticle" },
                },
              },
            },
            "400": { $ref: "#/components/responses/BadRequest" },
            "401": { $ref: "#/components/responses/Unauthorized" },
            "403": { $ref: "#/components/responses/Forbidden" },
          },
        },
      },
      "/api/admin/news/{id}": {
        get: {
          operationId: "getNewsById",
          summary: "Get one news article",
          security: [{ bearerApiKey: [] }],
          parameters: [{ $ref: "#/components/parameters/NewsId" }],
          responses: {
            "200": {
              description: "News article",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/NewsArticle" },
                },
              },
            },
            "401": { $ref: "#/components/responses/Unauthorized" },
            "403": { $ref: "#/components/responses/Forbidden" },
            "404": { $ref: "#/components/responses/NotFound" },
          },
        },
        delete: {
          operationId: "deleteNews",
          summary: "Delete a news article",
          description:
            "Permanently deletes a news article. Requires the API key owner to be an **Admin** (Moderators cannot delete via API).",
          security: [{ bearerApiKey: [] }],
          parameters: [{ $ref: "#/components/parameters/NewsId" }],
          responses: {
            "200": {
              description: "Article deleted",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    required: ["success"],
                    properties: { success: { type: "boolean", const: true } },
                  },
                },
              },
            },
            "401": { $ref: "#/components/responses/Unauthorized" },
            "403": { $ref: "#/components/responses/Forbidden" },
            "404": { $ref: "#/components/responses/NotFound" },
          },
        },
        patch: {
          operationId: "updateNews",
          summary: "Update a news article",
          description:
            "Partial update of title, content, excerpt, images, or tags. Does not change status; use the publish endpoint to go live. Returns `publicUrl` for sharing draft previews with reviewers.",
          security: [{ bearerApiKey: [] }],
          parameters: [{ $ref: "#/components/parameters/NewsId" }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/UpdateNewsRequest" },
              },
            },
          },
          responses: {
            "200": {
              description: "Updated article",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/NewsArticle" },
                },
              },
            },
            "400": { $ref: "#/components/responses/BadRequest" },
            "401": { $ref: "#/components/responses/Unauthorized" },
            "403": { $ref: "#/components/responses/Forbidden" },
            "404": { $ref: "#/components/responses/NotFound" },
          },
        },
      },
      "/api/admin/media/upload-url": {
        post: {
          operationId: "createCmsMediaUploadUrl",
          summary: "Presigned URL for a CMS image upload",
          description:
            "Returns a short-lived S3 PUT URL and an S3 key under `news/{uuid}.{ext}` or `teams/{uuid}.{ext}` depending on `folder` (default `news`). Requires an API key with the matching scope (`news` or `teams`). Upload the file directly to S3, then call `/api/admin/media/process` for raster images before attaching the key via news or team create/PATCH.",
          security: [{ bearerApiKey: [] }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/MediaUploadUrlRequest" },
              },
            },
          },
          responses: {
            "200": {
              description: "Upload URL and S3 key",
              content: {
                "application/json": {
                  schema: {
                    $ref: "#/components/schemas/MediaUploadUrlResponse",
                  },
                },
              },
            },
            "400": { $ref: "#/components/responses/BadRequest" },
            "401": { $ref: "#/components/responses/Unauthorized" },
            "403": { $ref: "#/components/responses/Forbidden" },
          },
        },
      },
      "/api/admin/media/process": {
        post: {
          operationId: "processCmsMediaImage",
          summary: "Trigger responsive image processing",
          description:
            "Queues the image processor Lambda for a key under `news/` or `teams/`. Requires an API key with the scope matching the key prefix. Omit for SVG uploads. Call after a successful S3 PUT.",
          security: [{ bearerApiKey: [] }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/MediaProcessRequest" },
              },
            },
          },
          responses: {
            "200": {
              description: "Processing accepted",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    required: ["ok"],
                    properties: { ok: { type: "boolean", const: true } },
                  },
                },
              },
            },
            "400": { $ref: "#/components/responses/BadRequest" },
            "401": { $ref: "#/components/responses/Unauthorized" },
            "403": { $ref: "#/components/responses/Forbidden" },
          },
        },
      },
      "/api/admin/news/{id}/publish": {
        post: {
          operationId: "publishNews",
          summary: "Publish a news article",
          description:
            "Sets status to published. Idempotent when the article is already published. Publishing may trigger public homepage updates and social sharing.",
          security: [{ bearerApiKey: [] }],
          parameters: [{ $ref: "#/components/parameters/NewsId" }],
          responses: {
            "200": {
              description:
                "Published article (or unchanged if already published)",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/NewsArticle" },
                },
              },
            },
            "401": { $ref: "#/components/responses/Unauthorized" },
            "403": { $ref: "#/components/responses/Forbidden" },
            "404": { $ref: "#/components/responses/NotFound" },
          },
        },
      },
      "/api/admin/events": {
        get: {
          operationId: "listEvents",
          summary: "List club events",
          description: "Requires an API key with the `events` scope.",
          security: [{ bearerApiKey: [] }],
          responses: {
            "200": {
              description: "All club events",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/EventListResponse" },
                },
              },
            },
            "401": { $ref: "#/components/responses/Unauthorized" },
            "403": { $ref: "#/components/responses/Forbidden" },
          },
        },
        post: {
          operationId: "createEvent",
          summary: "Create a club event",
          description: "Requires an API key with the `events` scope.",
          security: [{ bearerApiKey: [] }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/CreateEventRequest" },
              },
            },
          },
          responses: {
            "201": {
              description: "Event created",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Event" },
                },
              },
            },
            "400": { $ref: "#/components/responses/BadRequest" },
            "401": { $ref: "#/components/responses/Unauthorized" },
            "403": { $ref: "#/components/responses/Forbidden" },
          },
        },
      },
      "/api/admin/events/{id}": {
        get: {
          operationId: "getEventById",
          summary: "Get one club event",
          security: [{ bearerApiKey: [] }],
          parameters: [{ $ref: "#/components/parameters/EventId" }],
          responses: {
            "200": {
              description: "Club event",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Event" },
                },
              },
            },
            "401": { $ref: "#/components/responses/Unauthorized" },
            "403": { $ref: "#/components/responses/Forbidden" },
            "404": { $ref: "#/components/responses/NotFound" },
          },
        },
        patch: {
          operationId: "updateEvent",
          summary: "Update a club event",
          description:
            "Partial update of event fields. Requires an API key with the `events` scope.",
          security: [{ bearerApiKey: [] }],
          parameters: [{ $ref: "#/components/parameters/EventId" }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/UpdateEventRequest" },
              },
            },
          },
          responses: {
            "200": {
              description: "Updated event",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Event" },
                },
              },
            },
            "400": { $ref: "#/components/responses/BadRequest" },
            "401": { $ref: "#/components/responses/Unauthorized" },
            "403": { $ref: "#/components/responses/Forbidden" },
            "404": { $ref: "#/components/responses/NotFound" },
          },
        },
        delete: {
          operationId: "deleteEvent",
          summary: "Delete a club event",
          description: "Requires an API key with the `events` scope.",
          security: [{ bearerApiKey: [] }],
          parameters: [{ $ref: "#/components/parameters/EventId" }],
          responses: {
            "200": {
              description: "Event deleted",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    required: ["success"],
                    properties: { success: { type: "boolean", const: true } },
                  },
                },
              },
            },
            "401": { $ref: "#/components/responses/Unauthorized" },
            "403": { $ref: "#/components/responses/Forbidden" },
            "404": { $ref: "#/components/responses/NotFound" },
          },
        },
      },
      "/api/admin/volunteer-events": {
        get: {
          operationId: "listVolunteerEvents",
          summary: "List volunteer events",
          description: "Requires an API key with the `volunteerEvents` scope.",
          security: [{ bearerApiKey: [] }],
          responses: {
            "200": {
              description: "All volunteer events",
              content: {
                "application/json": {
                  schema: {
                    $ref: "#/components/schemas/VolunteerEventListResponse",
                  },
                },
              },
            },
            "401": { $ref: "#/components/responses/Unauthorized" },
            "403": { $ref: "#/components/responses/Forbidden" },
          },
        },
        post: {
          operationId: "createVolunteerEvent",
          summary: "Create a volunteer event",
          description:
            "Creates a volunteer event with shifts and roles. The server assigns the event id and fresh ids for every shift and role (any ids in the request body are ignored). Requires an API key with the `volunteerEvents` scope; the key owner must be an Admin or Moderator with CMS access.",
          security: [{ bearerApiKey: [] }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/CreateVolunteerEventRequest",
                },
              },
            },
          },
          responses: {
            "201": {
              description: "Volunteer event created",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/VolunteerEvent" },
                },
              },
            },
            "400": { $ref: "#/components/responses/BadRequest" },
            "401": { $ref: "#/components/responses/Unauthorized" },
            "403": { $ref: "#/components/responses/Forbidden" },
          },
        },
      },
      "/api/admin/volunteer-events/{id}": {
        get: {
          operationId: "getVolunteerEventById",
          summary: "Get one volunteer event",
          security: [{ bearerApiKey: [] }],
          parameters: [{ $ref: "#/components/parameters/VolunteerEventId" }],
          responses: {
            "200": {
              description: "Volunteer event",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/VolunteerEvent" },
                },
              },
            },
            "401": { $ref: "#/components/responses/Unauthorized" },
            "403": { $ref: "#/components/responses/Forbidden" },
            "404": { $ref: "#/components/responses/NotFound" },
          },
        },
        patch: {
          operationId: "updateVolunteerEvent",
          summary: "Update a volunteer event",
          description:
            "Partial update of event fields. When `shifts` is included, it **fully replaces** the shifts array: keep every shift and role you still need (include stable ids from GET responses). New shifts/roles may omit `id` (the server assigns one). Provided ids must belong to this event (roles must belong to their shift); unknown or duplicate ids return **400**. Omit `shifts` to leave shifts unchanged. Removing a shift or role that has active (non-canceled) registrations returns **409 Conflict** with `error.reason` = `registrations_block_removal`. Requires an API key with the `volunteerEvents` scope; the key owner must be an Admin or Moderator with CMS access.",
          security: [{ bearerApiKey: [] }],
          parameters: [{ $ref: "#/components/parameters/VolunteerEventId" }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/UpdateVolunteerEventRequest",
                },
              },
            },
          },
          responses: {
            "200": {
              description: "Updated volunteer event",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/VolunteerEvent" },
                },
              },
            },
            "400": { $ref: "#/components/responses/BadRequest" },
            "401": { $ref: "#/components/responses/Unauthorized" },
            "403": { $ref: "#/components/responses/Forbidden" },
            "404": { $ref: "#/components/responses/NotFound" },
            "409": { $ref: "#/components/responses/Conflict" },
          },
        },
      },
      "/api/admin/volunteer-events/{id}/registrations": {
        get: {
          operationId: "listVolunteerEventRegistrations",
          summary: "List registrations for a volunteer event",
          description:
            "Returns all signups/registrations for the volunteer event. Requires an API key with the `volunteerEvents` scope.",
          security: [{ bearerApiKey: [] }],
          parameters: [{ $ref: "#/components/parameters/VolunteerEventId" }],
          responses: {
            "200": {
              description: "Registrations for the volunteer event",
              content: {
                "application/json": {
                  schema: {
                    $ref: "#/components/schemas/VolunteerEventRegistrationListResponse",
                  },
                },
              },
            },
            "401": { $ref: "#/components/responses/Unauthorized" },
            "403": { $ref: "#/components/responses/Forbidden" },
            "404": { $ref: "#/components/responses/NotFound" },
          },
        },
      },
      "/api/admin/bus": {
        get: {
          operationId: "listBusBookings",
          summary: "List bus bookings",
          description: "Requires an API key with the `bus` scope.",
          security: [{ bearerApiKey: [] }],
          responses: {
            "200": {
              description: "All bus bookings",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/BusListResponse" },
                },
              },
            },
            "401": { $ref: "#/components/responses/Unauthorized" },
            "403": { $ref: "#/components/responses/Forbidden" },
          },
        },
        post: {
          operationId: "createBusBooking",
          summary: "Create a bus booking",
          security: [{ bearerApiKey: [] }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/CreateBusRequest" },
              },
            },
          },
          responses: {
            "201": {
              description: "Booking created",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/BusBooking" },
                },
              },
            },
            "400": { $ref: "#/components/responses/BadRequest" },
            "401": { $ref: "#/components/responses/Unauthorized" },
            "403": { $ref: "#/components/responses/Forbidden" },
          },
        },
      },
      "/api/admin/bus/{id}": {
        get: {
          operationId: "getBusBookingById",
          summary: "Get one bus booking",
          security: [{ bearerApiKey: [] }],
          parameters: [{ $ref: "#/components/parameters/BusId" }],
          responses: {
            "200": {
              description: "Bus booking",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/BusBooking" },
                },
              },
            },
            "401": { $ref: "#/components/responses/Unauthorized" },
            "403": { $ref: "#/components/responses/Forbidden" },
            "404": { $ref: "#/components/responses/NotFound" },
          },
        },
        patch: {
          operationId: "updateBusBooking",
          summary: "Update a bus booking",
          security: [{ bearerApiKey: [] }],
          parameters: [{ $ref: "#/components/parameters/BusId" }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/UpdateBusRequest" },
              },
            },
          },
          responses: {
            "200": {
              description: "Updated booking",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/BusBooking" },
                },
              },
            },
            "400": { $ref: "#/components/responses/BadRequest" },
            "401": { $ref: "#/components/responses/Unauthorized" },
            "403": { $ref: "#/components/responses/Forbidden" },
            "404": { $ref: "#/components/responses/NotFound" },
          },
        },
        delete: {
          operationId: "deleteBusBooking",
          summary: "Delete a bus booking",
          description:
            "Permanently deletes a bus booking. Requires an API key with the `bus` scope.",
          security: [{ bearerApiKey: [] }],
          parameters: [{ $ref: "#/components/parameters/BusId" }],
          responses: {
            "200": {
              description: "Booking deleted",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    required: ["success"],
                    properties: { success: { type: "boolean", const: true } },
                  },
                },
              },
            },
            "401": { $ref: "#/components/responses/Unauthorized" },
            "403": { $ref: "#/components/responses/Forbidden" },
            "404": { $ref: "#/components/responses/NotFound" },
          },
        },
      },
      "/api/admin/teams": {
        get: {
          operationId: "listTeams",
          summary: "List teams",
          description: "Requires an API key with the `teams` scope.",
          security: [{ bearerApiKey: [] }],
          responses: {
            "200": {
              description: "All teams",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/TeamListResponse" },
                },
              },
            },
            "401": { $ref: "#/components/responses/Unauthorized" },
            "403": { $ref: "#/components/responses/Forbidden" },
          },
        },
        post: {
          operationId: "createTeam",
          summary: "Create a team",
          description:
            "Creates a team with a server-generated id and URL slug from the name. Requires an API key with the `teams` scope.",
          security: [{ bearerApiKey: [] }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/CreateTeamRequest" },
              },
            },
          },
          responses: {
            "201": {
              description: "Team created",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Team" },
                },
              },
            },
            "400": { $ref: "#/components/responses/BadRequest" },
            "401": { $ref: "#/components/responses/Unauthorized" },
            "403": { $ref: "#/components/responses/Forbidden" },
          },
        },
      },
      "/api/admin/teams/{id}": {
        get: {
          operationId: "getTeamById",
          summary: "Get one team",
          security: [{ bearerApiKey: [] }],
          parameters: [{ $ref: "#/components/parameters/TeamId" }],
          responses: {
            "200": {
              description: "Team",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Team" },
                },
              },
            },
            "401": { $ref: "#/components/responses/Unauthorized" },
            "403": { $ref: "#/components/responses/Forbidden" },
            "404": { $ref: "#/components/responses/NotFound" },
          },
        },
        patch: {
          operationId: "updateTeam",
          summary: "Update a team",
          description:
            "Partial update of team fields including `trainingSchedules` (replaces the array when included). The slug is regenerated when `name` changes. Requires an API key with the `teams` scope.",
          security: [{ bearerApiKey: [] }],
          parameters: [{ $ref: "#/components/parameters/TeamId" }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/UpdateTeamRequest" },
              },
            },
          },
          responses: {
            "200": {
              description: "Updated team",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Team" },
                },
              },
            },
            "400": { $ref: "#/components/responses/BadRequest" },
            "401": { $ref: "#/components/responses/Unauthorized" },
            "403": { $ref: "#/components/responses/Forbidden" },
            "404": { $ref: "#/components/responses/NotFound" },
          },
        },
        delete: {
          operationId: "deleteTeam",
          summary: "Delete a team",
          description: "Requires an API key with the `teams` scope.",
          security: [{ bearerApiKey: [] }],
          parameters: [{ $ref: "#/components/parameters/TeamId" }],
          responses: {
            "200": {
              description: "Team deleted",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    required: ["success"],
                    properties: { success: { type: "boolean", const: true } },
                  },
                },
              },
            },
            "401": { $ref: "#/components/responses/Unauthorized" },
            "403": { $ref: "#/components/responses/Forbidden" },
            "404": { $ref: "#/components/responses/NotFound" },
          },
        },
      },
    },
    components: {
      securitySchemes: {
        bearerApiKey: {
          type: "http",
          scheme: "bearer",
          description:
            "CMS API key issued in the admin UI (`/admin/api-keys`). Format: `vcm_<uuid>_<secret>`. The key must include the resource scope among its granted scopes.",
        },
      },
      parameters: {
        NewsId: {
          name: "id",
          in: "path",
          required: true,
          schema: { type: "string", format: "uuid" },
        },
        EventId: {
          name: "id",
          in: "path",
          required: true,
          schema: { type: "string", format: "uuid" },
        },
        VolunteerEventId: {
          name: "id",
          in: "path",
          required: true,
          schema: { type: "string", format: "uuid" },
        },
        BusId: {
          name: "id",
          in: "path",
          required: true,
          schema: { type: "string", format: "uuid" },
        },
        TeamId: {
          name: "id",
          in: "path",
          required: true,
          schema: { type: "string", format: "uuid" },
        },
      },
      responses: {
        Unauthorized: {
          description: "Missing, invalid, or expired API key",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/ApiError" },
            },
          },
        },
        Forbidden: {
          description:
            "API key scope or member role does not allow this action",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/ApiError" },
            },
          },
        },
        NotFound: {
          description: "Resource not found",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/ApiError" },
            },
          },
        },
        BadRequest: {
          description: "Invalid request",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/ApiError" },
            },
          },
        },
        Conflict: {
          description:
            "Update conflicts with existing registrations (e.g. volunteer event PATCH when removing shifts/roles). Response includes `error.reason` = `registrations_block_removal` and `error.details` listing affected shift/role ids.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/ApiError" },
            },
          },
        },
      },
      schemas: {
        ApiError: {
          type: "object",
          required: ["error"],
          properties: {
            error: {
              type: "object",
              required: ["code", "message"],
              properties: {
                code: { type: "string" },
                message: { type: "string" },
                reason: {
                  type: "string",
                  description:
                    "Machine-readable auth failure cause (e.g. missing_token, expired, wrong_scope, admin_required)",
                },
                details: {
                  type: "array",
                  items: {
                    type: "object",
                    required: ["path", "message"],
                    properties: {
                      path: { type: "string" },
                      message: { type: "string" },
                    },
                  },
                  description: "Validation errors for 400 responses",
                },
              },
            },
          },
        },
        CreateNewsRequest: {
          type: "object",
          required: ["title", "content"],
          properties: {
            title: { type: "string", minLength: 1, maxLength: 200 },
            content: {
              type: "string",
              minLength: 1,
              description:
                "HTML content (e.g. from the admin rich-text editor)",
            },
            excerpt: { type: "string", maxLength: 500 },
            imageS3Keys: {
              type: "array",
              items: { type: "string" },
              description: "S3 keys under `news/` from the media upload flow",
            },
            tags: { type: "array", items: { type: "string" } },
          },
        },
        MediaUploadUrlRequest: {
          type: "object",
          required: ["filename", "contentType"],
          properties: {
            filename: { type: "string", minLength: 1 },
            contentType: {
              type: "string",
              enum: [
                "image/png",
                "image/jpeg",
                "image/gif",
                "image/webp",
                "image/svg+xml",
              ],
            },
            folder: {
              type: "string",
              enum: ["news", "teams"],
              default: "news",
              description:
                "S3 key prefix / required API key scope (`news` or `teams`)",
            },
          },
        },
        MediaUploadUrlResponse: {
          type: "object",
          required: ["uploadUrl", "key", "expiresIn"],
          properties: {
            uploadUrl: { type: "string", format: "uri" },
            key: {
              type: "string",
              description:
                "S3 object key, e.g. news/{uuid}.jpg or teams/{uuid}.jpg",
            },
            expiresIn: {
              type: "integer",
              description: "Presigned PUT validity in seconds",
            },
          },
        },
        MediaProcessRequest: {
          type: "object",
          required: ["s3Key"],
          properties: {
            s3Key: {
              type: "string",
              description:
                "Key returned from upload-url; must start with news/ or teams/",
            },
          },
        },
        UpdateNewsRequest: {
          type: "object",
          minProperties: 1,
          properties: {
            title: { type: "string", minLength: 1, maxLength: 200 },
            content: {
              type: "string",
              minLength: 1,
              description:
                "HTML content (e.g. from the admin rich-text editor)",
            },
            excerpt: { type: "string", maxLength: 500 },
            imageS3Keys: {
              type: "array",
              items: { type: "string" },
              description: "S3 keys under `news/` from the media upload flow",
            },
            tags: { type: "array", items: { type: "string" } },
          },
        },
        NewsArticle: {
          type: "object",
          required: [
            "id",
            "type",
            "title",
            "slug",
            "content",
            "status",
            "publicUrl",
            "imageUrls",
            "createdAt",
            "updatedAt",
          ],
          properties: {
            id: { type: "string", format: "uuid" },
            type: { type: "string", const: "article" },
            title: { type: "string" },
            slug: { type: "string" },
            content: { type: "string" },
            excerpt: { type: "string" },
            status: {
              type: "string",
              enum: ["draft", "published", "archived"],
            },
            publicUrl: {
              type: "string",
              format: "uri",
              description:
                "Canonical public page URL (`/news/{id}`). Works for drafts so reviewers can open the article before publish.",
            },
            imageS3Keys: { type: "array", items: { type: "string" } },
            imageUrls: {
              type: "array",
              items: { type: "string", format: "uri" },
              description:
                "Public CDN URLs for gallery images, same order as imageS3Keys",
            },
            tags: { type: "array", items: { type: "string" } },
            createdAt: { type: "string", format: "date-time" },
            updatedAt: { type: "string", format: "date-time" },
          },
        },
        NewsListResponse: {
          type: "object",
          required: ["items"],
          properties: {
            items: {
              type: "array",
              items: { $ref: "#/components/schemas/NewsArticle" },
            },
            nextCursor: { type: "string" },
          },
        },
        Event: {
          type: "object",
          required: [
            "id",
            "type",
            "title",
            "startDate",
            "createdAt",
            "updatedAt",
          ],
          properties: {
            id: { type: "string", format: "uuid" },
            type: { type: "string", const: "event" },
            title: { type: "string" },
            description: { type: "string" },
            startDate: { type: "string", format: "date-time" },
            endDate: { type: "string", format: "date-time" },
            location: { type: "string" },
            variant: { type: "string" },
            teamIds: {
              type: "array",
              items: { type: "string", format: "uuid" },
            },
            ttl: { type: "integer" },
            createdAt: { type: "string", format: "date-time" },
            updatedAt: { type: "string", format: "date-time" },
          },
        },
        EventListResponse: {
          type: "object",
          required: ["items"],
          properties: {
            items: {
              type: "array",
              items: { $ref: "#/components/schemas/Event" },
            },
          },
        },
        CreateEventRequest: {
          type: "object",
          required: ["title", "startDate"],
          properties: {
            title: { type: "string", minLength: 1, maxLength: 200 },
            description: { type: "string" },
            startDate: { type: "string", format: "date-time" },
            endDate: { type: "string", format: "date-time" },
            location: { type: "string" },
            variant: { type: "string" },
            teamIds: {
              type: "array",
              items: { type: "string", format: "uuid" },
            },
          },
        },
        UpdateEventRequest: {
          type: "object",
          minProperties: 1,
          properties: {
            title: { type: "string", minLength: 1, maxLength: 200 },
            description: { type: ["string", "null"] },
            startDate: { type: "string", format: "date-time" },
            endDate: { type: "string", format: "date-time" },
            location: { type: ["string", "null"] },
            variant: { type: ["string", "null"] },
            teamIds: {
              type: "array",
              items: { type: "string", format: "uuid" },
            },
          },
        },
        TrainingSchedule: {
          type: "object",
          required: ["days", "startTime", "endTime", "locationId"],
          properties: {
            days: {
              type: "array",
              items: { type: "integer", minimum: 0, maximum: 6 },
              description: "0 = Sunday through 6 = Saturday (dayjs convention)",
            },
            startTime: {
              type: "string",
              pattern: "^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$",
              description: "HH:MM",
            },
            endTime: {
              type: "string",
              pattern: "^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$",
              description: "HH:MM",
            },
            locationId: { type: "string", format: "uuid" },
          },
        },
        Team: {
          type: "object",
          required: [
            "id",
            "type",
            "name",
            "slug",
            "gender",
            "createdAt",
            "updatedAt",
          ],
          properties: {
            id: { type: "string", format: "uuid" },
            type: { type: "string", const: "team" },
            name: { type: "string" },
            slug: { type: "string" },
            description: { type: "string" },
            sbvvTeamId: { type: "string" },
            ageGroup: { type: "string" },
            gender: { type: "string", enum: ["male", "female", "mixed"] },
            league: { type: "string" },
            isYouth: { type: "boolean" },
            experienceLevels: {
              type: "array",
              items: { type: "string", enum: ["beginner", "hobby", "league"] },
              description:
                "Experience levels this team targets; omit or clear with null on PATCH",
            },
            trainerIds: { type: "array", items: { type: "string" } },
            pointOfContactIds: { type: "array", items: { type: "string" } },
            pictureS3Keys: {
              type: "array",
              items: { type: "string" },
              description: "S3 keys under `teams/` from the media upload flow",
            },
            pictureUrls: {
              type: "array",
              items: { type: "string", format: "uri" },
              description: "CDN URLs for `pictureS3Keys` (same order)",
            },
            trainingSchedules: {
              type: "array",
              items: { $ref: "#/components/schemas/TrainingSchedule" },
            },
            createdAt: { type: "string", format: "date-time" },
            updatedAt: { type: "string", format: "date-time" },
          },
        },
        TeamListResponse: {
          type: "object",
          required: ["items"],
          properties: {
            items: {
              type: "array",
              items: { $ref: "#/components/schemas/Team" },
            },
          },
        },
        CreateTeamRequest: {
          type: "object",
          required: ["name", "gender"],
          properties: {
            name: { type: "string", minLength: 1, maxLength: 100 },
            description: { type: "string" },
            sbvvTeamId: { type: "string" },
            ageGroup: { type: "string" },
            gender: { type: "string", enum: ["male", "female", "mixed"] },
            league: { type: "string" },
            isYouth: { type: "boolean" },
            experienceLevels: {
              type: "array",
              items: { type: "string", enum: ["beginner", "hobby", "league"] },
              description:
                "Experience levels this team targets; omit or clear with null on PATCH",
            },
            trainerIds: { type: "array", items: { type: "string" } },
            pointOfContactIds: { type: "array", items: { type: "string" } },
            pictureS3Keys: {
              type: "array",
              items: { type: "string" },
              description: "S3 keys under `teams/` from the media upload flow",
            },
            trainingSchedules: {
              type: "array",
              items: { $ref: "#/components/schemas/TrainingSchedule" },
            },
          },
        },
        UpdateTeamRequest: {
          type: "object",
          minProperties: 1,
          properties: {
            name: { type: "string", minLength: 1, maxLength: 100 },
            description: { type: ["string", "null"] },
            sbvvTeamId: { type: ["string", "null"] },
            ageGroup: { type: ["string", "null"] },
            gender: { type: "string", enum: ["male", "female", "mixed"] },
            league: { type: ["string", "null"] },
            isYouth: { type: "boolean" },
            experienceLevels: {
              description: "Send null or [] to clear stored levels",
              oneOf: [
                { type: "null" },
                {
                  type: "array",
                  items: {
                    type: "string",
                    enum: ["beginner", "hobby", "league"],
                  },
                },
              ],
            },
            trainerIds: { type: "array", items: { type: "string" } },
            pointOfContactIds: { type: "array", items: { type: "string" } },
            pictureS3Keys: {
              type: "array",
              items: { type: "string" },
              description: "S3 keys under `teams/` from the media upload flow",
            },
            trainingSchedules: {
              type: "array",
              items: { $ref: "#/components/schemas/TrainingSchedule" },
            },
          },
        },
        VolunteerEvent: {
          type: "object",
          required: [
            "id",
            "type",
            "title",
            "organizerName",
            "organizerEmail",
            "shifts",
            "createdAt",
            "updatedAt",
          ],
          properties: {
            id: { type: "string", format: "uuid" },
            type: { type: "string", const: "volunteerEvent" },
            title: { type: "string" },
            description: { type: "string" },
            location: { type: "string" },
            locationUrl: { type: "string" },
            organizerName: { type: "string" },
            organizerEmail: { type: "string", format: "email" },
            askForTShirtSize: { type: "boolean" },
            archived: { type: "boolean" },
            shifts: { type: "array", items: { type: "object" } },
            createdAt: { type: "string", format: "date-time" },
            updatedAt: { type: "string", format: "date-time" },
          },
        },
        VolunteerEventListResponse: {
          type: "object",
          required: ["items"],
          properties: {
            items: {
              type: "array",
              items: { $ref: "#/components/schemas/VolunteerEvent" },
            },
          },
        },
        VolunteerEventRole: {
          type: "object",
          required: ["label", "minCapacity"],
          properties: {
            id: { type: "string", format: "uuid" },
            label: { type: "string" },
            description: { type: "string" },
            minCapacity: { type: "integer", minimum: 0 },
            maxCapacity: { type: "integer", minimum: 1 },
            minAge: { type: "integer", minimum: 0, maximum: 120 },
          },
        },
        VolunteerEventShift: {
          type: "object",
          required: ["label", "startDate", "roles"],
          properties: {
            id: { type: "string", format: "uuid" },
            label: { type: "string" },
            startDate: { type: "string", format: "date-time" },
            endDate: { type: "string", format: "date-time" },
            archivedAt: { type: "string", format: "date-time" },
            roles: {
              type: "array",
              items: { $ref: "#/components/schemas/VolunteerEventRole" },
            },
          },
        },
        CreateVolunteerEventRequest: {
          type: "object",
          required: ["title", "organizerName", "organizerEmail", "shifts"],
          properties: {
            type: { type: "string", const: "volunteerEvent" },
            title: { type: "string" },
            description: { type: "string" },
            location: { type: "string" },
            locationUrl: { type: "string" },
            organizerName: { type: "string" },
            organizerEmail: { type: "string", format: "email" },
            askForTShirtSize: { type: "boolean" },
            askForAssociation: { type: "boolean" },
            shifts: {
              type: "array",
              items: { $ref: "#/components/schemas/VolunteerEventShift" },
            },
          },
        },
        UpdateVolunteerEventRequest: {
          type: "object",
          minProperties: 1,
          properties: {
            title: { type: "string" },
            description: { type: "string" },
            location: { type: "string" },
            locationUrl: { type: "string" },
            organizerName: { type: "string" },
            organizerEmail: { type: "string", format: "email" },
            askForTShirtSize: { type: "boolean" },
            askForAssociation: { type: "boolean" },
            shifts: {
              type: "array",
              items: { $ref: "#/components/schemas/VolunteerEventShift" },
            },
          },
        },
        VolunteerEventRegistration: {
          type: "object",
          required: [
            "id",
            "type",
            "firstName",
            "lastName",
            "email",
            "dateOfBirth",
            "preferredRoleIds",
            "eventId",
            "shiftId",
            "status",
            "createdAt",
            "updatedAt",
          ],
          properties: {
            id: { type: "string", format: "uuid" },
            type: { type: "string", const: "volunteerSignup" },
            firstName: { type: "string" },
            lastName: { type: "string" },
            email: { type: "string", format: "email" },
            dateOfBirth: { type: "string", format: "date" },
            preferredRoleIds: {
              type: "array",
              items: { type: "string", format: "uuid" },
            },
            association: { type: "string" },
            mobilePhone: { type: "string" },
            emergencyContact: { type: "string" },
            note: { type: "string" },
            tShirtSize: { type: "string" },
            eventId: { type: "string", format: "uuid" },
            shiftId: { type: "string", format: "uuid" },
            status: {
              type: "string",
              enum: ["pending", "confirmed", "canceled"],
            },
            assignedRoleId: { type: "string", format: "uuid" },
            createdAt: { type: "string", format: "date-time" },
            updatedAt: { type: "string", format: "date-time" },
          },
        },
        VolunteerEventRegistrationListResponse: {
          type: "object",
          required: ["items"],
          properties: {
            items: {
              type: "array",
              items: {
                $ref: "#/components/schemas/VolunteerEventRegistration",
              },
            },
          },
        },
        BusBooking: {
          type: "object",
          required: [
            "id",
            "type",
            "driver",
            "from",
            "to",
            "ttl",
            "createdAt",
            "updatedAt",
          ],
          properties: {
            id: { type: "string", format: "uuid" },
            type: { type: "string", const: "bus" },
            driver: { type: "string" },
            comment: { type: "string" },
            from: { type: "string", format: "date-time" },
            to: { type: "string", format: "date-time" },
            ttl: { type: "integer" },
            createdAt: { type: "string", format: "date-time" },
            updatedAt: { type: "string", format: "date-time" },
          },
        },
        BusListResponse: {
          type: "object",
          required: ["items"],
          properties: {
            items: {
              type: "array",
              items: { $ref: "#/components/schemas/BusBooking" },
            },
          },
        },
        CreateBusRequest: {
          type: "object",
          required: ["driver", "from", "to"],
          properties: {
            driver: { type: "string", minLength: 1 },
            comment: { type: "string" },
            from: { type: "string", format: "date-time" },
            to: { type: "string", format: "date-time" },
            type: { type: "string", const: "bus" },
          },
        },
        UpdateBusRequest: {
          type: "object",
          minProperties: 1,
          properties: {
            driver: { type: "string", minLength: 1 },
            comment: { type: "string" },
            from: { type: "string", format: "date-time" },
            to: { type: "string", format: "date-time" },
          },
        },
      },
    },
  };
}
