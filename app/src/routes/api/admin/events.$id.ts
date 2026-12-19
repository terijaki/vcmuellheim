/**
 * Programmatic CMS API — single event
 */

import {
  deleteEventApi,
  getEventApi,
  updateEventApi,
} from "@webapp/server/functions/admin-api/events.server";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/admin/events/$id")({
  server: {
    handlers: {
      GET: ({ request, params }) => getEventApi(request, params.id),
      PATCH: ({ request, params }) => updateEventApi(request, params.id),
      DELETE: ({ request, params }) => deleteEventApi(request, params.id),
    },
  },
});
