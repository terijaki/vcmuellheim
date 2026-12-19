import { handleGetPublishedNews } from "@webapp/server/functions/news.server";
import { RSS_FEED_HEADERS } from "@webapp/utils/discoverability-headers";
import { buildNewsRssXml } from "@webapp/utils/rss-xml";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/rss.xml")({
  server: {
    handlers: {
      GET: async () => {
        let items: Array<{
          id: string;
          title: string;
          publishedAt: string;
          description?: string;
        }> = [];
        try {
          const result = await handleGetPublishedNews({ limit: 50 });
          items = result.items.map((article) => ({
            id: article.id,
            title: article.title,
            publishedAt: article.createdAt,
            description: article.excerpt,
          }));
        } catch (error) {
          console.error("rss.xml: failed to load news", error);
        }

        return new Response(buildNewsRssXml(items), {
          status: 200,
          headers: RSS_FEED_HEADERS,
        });
      },
    },
  },
});
