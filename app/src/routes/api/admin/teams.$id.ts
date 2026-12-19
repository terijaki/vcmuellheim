/**
 * Programmatic CMS API — single team
 */

import {
  deleteTeamApi,
  getTeamApi,
  updateTeamApi,
} from "@webapp/server/functions/admin-api/teams.server";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/admin/teams/$id")({
  server: {
    handlers: {
      GET: ({ request, params }) => getTeamApi(request, params.id),
      PATCH: ({ request, params }) => updateTeamApi(request, params.id),
      DELETE: ({ request, params }) => deleteTeamApi(request, params.id),
    },
  },
});
