import { handleListTeams } from "@webapp/server/functions/teams.server";
import { PLAIN_TEXT_DISCOVERY_HEADERS } from "@webapp/utils/discoverability-headers";
import { buildLlmsTxt } from "@webapp/utils/llms-txt";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/llms.txt")({
  server: {
    handlers: {
      GET: async () => {
        let teams: Array<{
          name: string;
          slug: string;
          league?: string | null;
        }> = [];
        try {
          const result = await handleListTeams();
          teams = result.items.map((team) => ({
            name: team.name,
            slug: team.slug,
            league: team.league,
          }));
        } catch (error) {
          console.error("llms.txt: failed to load teams", error);
        }

        return new Response(buildLlmsTxt(teams), {
          status: 200,
          headers: PLAIN_TEXT_DISCOVERY_HEADERS,
        });
      },
    },
  },
});
