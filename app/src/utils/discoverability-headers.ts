/** Shared Cache-Control for agent/text discovery feeds (`/llms.txt`, `/llms-full.txt`). */
export const PLAIN_TEXT_DISCOVERY_HEADERS = {
  "Content-Type": "text/plain; charset=utf-8",
  "Cache-Control": "public, max-age=3600, s-maxage=3600",
} as const;

/** Shared headers for `/rss.xml`. */
export const RSS_FEED_HEADERS = {
  "Content-Type": "application/rss+xml; charset=utf-8",
  "Cache-Control": "public, max-age=3600, s-maxage=3600",
} as const;
