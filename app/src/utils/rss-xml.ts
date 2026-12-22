import { Club } from "@project.config";
import { escapeXml } from "./escape-xml";
import { canonicalUrl } from "./seo";

export type RssNewsItem = {
  id: string;
  title: string;
  /** ISO-8601 datetime used for pubDate. */
  publishedAt: string;
  description?: string;
};

function toRfc822(iso: string): string | undefined {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return undefined;
  return date.toUTCString();
}

function stripHtml(value: string): string {
  return value
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function buildNewsRssXml(
  items: RssNewsItem[],
  options: { baseUrl?: string; buildDate?: Date } = {},
): string {
  const baseUrl = options.baseUrl ?? Club.url;
  const channelLink = canonicalUrl("/", baseUrl);
  const feedLink = canonicalUrl("/rss.xml", baseUrl);
  const lastBuildDate = (options.buildDate ?? new Date()).toUTCString();

  const itemXml = items.map((item) => {
    const link = canonicalUrl(`/news/${item.id}`, baseUrl);
    const pubDate = toRfc822(item.publishedAt);
    const description = item.description
      ? stripHtml(item.description)
      : undefined;
    const lines = [
      "    <item>",
      `      <title>${escapeXml(item.title)}</title>`,
      `      <link>${escapeXml(link)}</link>`,
      `      <guid isPermaLink="true">${escapeXml(link)}</guid>`,
      ...(pubDate ? [`      <pubDate>${escapeXml(pubDate)}</pubDate>`] : []),
      ...(description
        ? [`      <description>${escapeXml(description)}</description>`]
        : []),
      "    </item>",
    ];
    return lines.join("\n");
  });

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0">',
    "  <channel>",
    `    <title>${escapeXml(`${Club.shortName} News`)}</title>`,
    `    <link>${escapeXml(channelLink)}</link>`,
    `    <description>${escapeXml(`Aktuelle News vom ${Club.name}`)}</description>`,
    `    <language>de</language>`,
    `    <lastBuildDate>${escapeXml(lastBuildDate)}</lastBuildDate>`,
    `    <atom:link xmlns:atom="http://www.w3.org/2005/Atom" href="${escapeXml(feedLink)}" rel="self" type="application/rss+xml" />`,
    ...itemXml,
    "  </channel>",
    "</rss>",
    "",
  ].join("\n");
}
