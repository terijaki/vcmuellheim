import { Club } from "@project.config";

export function buildRobotsTxt(
  sitemapUrl: string = `${Club.url}/sitemap.xml`,
): string {
  return [
    "User-agent: *",
    "Allow: /",
    "Disallow: /admin",
    "Disallow: /api",
    "",
    `Sitemap: ${sitemapUrl}`,
    "",
  ].join("\n");
}
