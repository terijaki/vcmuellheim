import { describe, expect, it } from "vite-plus/test";
import { buildRobotsTxt } from "./robots-txt";

describe("buildRobotsTxt", () => {
  it("allows crawlers and blocks admin and api", () => {
    const body = buildRobotsTxt("https://example.com/sitemap.xml");
    expect(body).toContain("User-agent: *");
    expect(body).toContain("Disallow: /admin");
    expect(body).toContain("Disallow: /api");
    expect(body).toContain("Sitemap: https://example.com/sitemap.xml");
  });
});
