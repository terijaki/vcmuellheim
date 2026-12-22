/**
 * Programmatic CMS API — events collection
 */

import {
  createEventApi,
  listEventsApi,
} from "@webapp/server/functions/admin-api/events.server";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/admin/events")({
  server: {
    handlers: {
      GET: ({ request }) => listEventsApi(request),
      POST: ({ request }) => createEventApi(request),
    },
  },
});
