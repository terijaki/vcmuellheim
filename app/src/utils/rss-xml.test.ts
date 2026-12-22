import { describe, expect, it } from "bun:test";
import { buildNewsRssXml } from "./rss-xml";

describe("buildNewsRssXml", () => {
  it("builds a valid RSS 2.0 document with escaped item fields", () => {
    const xml = buildNewsRssXml(
      [
        {
          id: "11111111-1111-1111-1111-111111111111",
          title: "Sieg & Freude <extra>",
          publishedAt: "2026-03-01T10:00:00.000Z",
          description: "<p>Kurzfassung mit <b>HTML</b> & Co.</p>",
        },
      ],
      {
        baseUrl: "https://example.com",
        buildDate: new Date("2026-03-02T00:00:00.000Z"),
      },
    );

    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
    expect(xml).toContain('<rss version="2.0">');
    expect(xml).toContain("<title>VC Müllheim News</title>");
    expect(xml).toContain("<link>https://example.com</link>");
    expect(xml).toContain("<language>de</language>");
    expect(xml).toContain("lastBuildDate");
    expect(xml).toContain("<title>Sieg &amp; Freude &lt;extra&gt;</title>");
    expect(xml).toContain(
      "<link>https://example.com/news/11111111-1111-1111-1111-111111111111</link>",
    );
    expect(xml).toContain('isPermaLink="true"');
    expect(xml).toContain(
      "<description>Kurzfassung mit HTML &amp; Co.</description>",
    );
    expect(xml).not.toContain("<b>");
  });

  it("supports an empty channel", () => {
    const xml = buildNewsRssXml([], {
      baseUrl: "https://example.com",
      buildDate: new Date("2026-03-02T00:00:00.000Z"),
    });
    expect(xml).toContain("<channel>");
    expect(xml).not.toContain("<item>");
  });
});
