import { collectSitemapEntries } from "@webapp/server/discoverability/sitemap-data.server";
import { buildSitemapXml } from "@webapp/utils/sitemap-xml";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/sitemap.xml")({
  server: {
    handlers: {
      GET: async () => {
        let entries;
        try {
          entries = await collectSitemapEntries();
        } catch (error) {
          console.error("sitemap.xml: collect failed", error);
          const { STATIC_SITEMAP_PATHS } =
            await import("@webapp/utils/sitemap-xml");
          entries = STATIC_SITEMAP_PATHS.map((path) => ({ path }));
        }

        const body = buildSitemapXml(entries);
        return new Response(body, {
          status: 200,
          headers: {
            "Content-Type": "application/xml; charset=utf-8",
            "Cache-Control": "public, max-age=1800, s-maxage=1800",
          },
        });
      },
    },
  },
});
