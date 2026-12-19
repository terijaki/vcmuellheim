import { collectLlmsFullData } from "@webapp/server/discoverability/llms-full-data.server";
import { PLAIN_TEXT_DISCOVERY_HEADERS } from "@webapp/utils/discoverability-headers";
import { buildLlmsFullTxt } from "@webapp/utils/llms-full-txt";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/llms-full.txt")({
  server: {
    handlers: {
      GET: async () => {
        let body: string;
        try {
          const data = await collectLlmsFullData();
          body = buildLlmsFullTxt(data);
        } catch (error) {
          console.error("llms-full.txt: collect failed", error);
          body = buildLlmsFullTxt({
            teams: [],
            locations: [],
            coaches: [],
            events: [],
            matches: [],
            news: [],
          });
        }

        return new Response(body, {
          status: 200,
          headers: PLAIN_TEXT_DISCOVERY_HEADERS,
        });
      },
    },
  },
});
