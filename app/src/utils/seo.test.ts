import { describe, expect, it } from "vite-plus/test";
import {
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
