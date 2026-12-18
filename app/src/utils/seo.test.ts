import { describe, expect, it } from "vite-plus/test";
import {
  buildRouteHead,
  buildSportsOrganizationJsonLd,
  canonicalUrl,
  escapeJsonLd,
  jsonLdScriptPayload,
  pageTitle,
} from "./seo";

describe("canonicalUrl", () => {
  it("normalizes root and nested paths", () => {
    expect(canonicalUrl("/", "https://example.com")).toBe("https://example.com");
    expect(canonicalUrl("/news/", "https://example.com")).toBe("https://example.com/news");
    expect(canonicalUrl("teams/foo", "https://example.com/")).toBe("https://example.com/teams/foo");
  });
});

describe("buildRouteHead", () => {
  it("sets matching twitter and og tags for a route", () => {
    const head = buildRouteHead({
      title: "Beispiel",
      description: "Beispiel Beschreibung",
      path: "/beispiel",
    });
    const meta = head.meta ?? [];
    const content = (attr: "name" | "property", key: string) =>
      meta.find((entry) => attr in entry && entry[attr] === key)?.content;
    expect(meta.some((entry) => "title" in entry && entry.title === "Beispiel | VC Müllheim")).toBe(
      true,
    );
    expect(content("name", "description")).toBe("Beispiel Beschreibung");
    expect(content("property", "og:title")).toBe("Beispiel | VC Müllheim");
    expect(content("property", "og:description")).toBe("Beispiel Beschreibung");
    expect(content("name", "twitter:title")).toBe("Beispiel | VC Müllheim");
    expect(content("name", "twitter:description")).toBe("Beispiel Beschreibung");
  });
});

describe("pageTitle", () => {
  it("uses club name alone for the homepage title", () => {
    expect(pageTitle("Volleyballclub Müllheim e.V.")).toBe("Volleyballclub Müllheim e.V.");
    expect(pageTitle("News")).toBe("News | VC Müllheim");
  });
});

describe("JSON-LD escaping", () => {
  it("escapes less-than for script safety", () => {
    expect(escapeJsonLd("</script><script>alert(1)")).toBe("\\u003c/script>\\u003cscript>alert(1)");
    expect(jsonLdScriptPayload({ html: "<b>x</b>" })).not.toContain("<");
  });
});

describe("buildSportsOrganizationJsonLd", () => {
  it("includes public club fields only", () => {
    const json = buildSportsOrganizationJsonLd();
    expect(json["@type"]).toBe("SportsOrganization");
    expect(json.email).toBe("info@vcmuellheim.de");
    expect(json.url).toBe("https://vcmuellheim.de");
  });
});
