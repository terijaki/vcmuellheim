/**
 * Programmatic CMS API — teams collection
 */

import {
  createTeamApi,
  listTeamsApi,
} from "@webapp/server/functions/admin-api/teams.server";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/admin/teams")({
  server: {
    handlers: {
      GET: ({ request }) => listTeamsApi(request),
      POST: ({ request }) => createTeamApi(request),
    },
  },
});
