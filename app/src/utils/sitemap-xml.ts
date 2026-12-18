import { canonicalUrl } from "./seo";

export type SitemapUrlEntry = {
  path: string;
  lastmod?: string;
};

function formatLastmod(iso?: string): string | undefined {
  if (!iso) return undefined;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return undefined;
  return date.toISOString().slice(0, 10);
}

export function buildSitemapXml(entries: SitemapUrlEntry[], baseUrl?: string): string {
  const urls = entries.map((entry) => {
    const loc = canonicalUrl(entry.path, baseUrl);
    const lastmod = formatLastmod(entry.lastmod);
    const lastmodTag = lastmod ? `\n    <lastmod>${lastmod}</lastmod>` : "";
    return `  <url>\n    <loc>${escapeXml(loc)}</loc>${lastmodTag}\n  </url>`;
  });

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls,
    "</urlset>",
    "",
  ].join("\n");
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export const STATIC_SITEMAP_PATHS = [
  "/",
  "/news",
  "/teams",
  "/tabelle",
  "/termine",
  "/fotos",
  "/live",
  "/bus",
  "/impressum",
  "/datenschutz",
  "/jugendschutz",
  "/satzung",
  "/beitragsordnung",
  "/brand",
] as const;
