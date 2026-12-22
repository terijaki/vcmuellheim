import { describe, expect, it } from "bun:test";
import { buildSitemapXml } from "./sitemap-xml";

describe("buildSitemapXml", () => {
  it("renders static and dynamic loc elements", () => {
    const xml = buildSitemapXml(
      [
        { path: "/" },
        {
          path: "/news/11111111-1111-4111-8111-111111111111",
          lastmod: "2024-06-01T12:00:00.000Z",
        },
      ],
      "https://example.com",
    );
    expect(xml).toContain("<loc>https://example.com</loc>");
    expect(xml).toContain(
      "<loc>https://example.com/news/11111111-1111-4111-8111-111111111111</loc>",
    );
    expect(xml).toContain("<lastmod>2024-06-01</lastmod>");
  });
});
