import { describe, expect, it } from "bun:test";
import {
  buildBreadcrumbListJsonLd,
  buildCalendarAlternateLink,
  buildNewsArticleJsonLd,
  buildRouteHead,
  buildSiteDiscoveryLinks,
  buildSportsEventJsonLd,
  buildSportsOrganizationJsonLd,
  buildSportsTeamJsonLd,
  buildWebSiteJsonLd,
  canonicalUrl,
  escapeJsonLd,
  jsonLdScriptPayload,
  pageTitle,
} from "./seo";

describe("canonicalUrl", () => {
  it("normalizes root and nested paths", () => {
    expect(canonicalUrl("/", "https://example.com")).toBe(
      "https://example.com",
    );
    expect(canonicalUrl("/news/", "https://example.com")).toBe(
      "https://example.com/news",
    );
    expect(canonicalUrl("teams/foo", "https://example.com/")).toBe(
      "https://example.com/teams/foo",
    );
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
    expect(
      meta.some(
        (entry) => "title" in entry && entry.title === "Beispiel | VC Müllheim",
      ),
    ).toBe(true);
    expect(content("name", "description")).toBe("Beispiel Beschreibung");
    expect(content("property", "og:title")).toBe("Beispiel | VC Müllheim");
    expect(content("property", "og:description")).toBe("Beispiel Beschreibung");
    expect(content("property", "og:type")).toBe("website");
    expect(content("name", "twitter:title")).toBe("Beispiel | VC Müllheim");
    expect(content("name", "twitter:description")).toBe(
      "Beispiel Beschreibung",
    );
  });

  it("sets article Open Graph tags for news", () => {
    const head = buildRouteHead({
      title: "Matchbericht",
      description: "Kurzfassung",
      path: "/news/11111111-1111-1111-1111-111111111111",
      ogType: "article",
      imageUrl: "https://media.example.com/news/cover.webp",
      publishedTime: "2026-03-01T10:00:00.000Z",
      modifiedTime: "2026-03-02T12:00:00.000Z",
    });
    const meta = head.meta ?? [];
    const content = (attr: "name" | "property", key: string) =>
      meta.find((entry) => attr in entry && entry[attr] === key)?.content;
    expect(content("property", "og:type")).toBe("article");
    expect(content("property", "og:image")).toBe(
      "https://media.example.com/news/cover.webp",
    );
    expect(content("property", "article:published_time")).toBe(
      "2026-03-01T10:00:00.000Z",
    );
    expect(content("property", "article:modified_time")).toBe(
      "2026-03-02T12:00:00.000Z",
    );
    expect(content("name", "twitter:image")).toBe(
      "https://media.example.com/news/cover.webp",
    );
  });

  it("merges extra discovery links after canonical", () => {
    const head = buildRouteHead({
      title: "Termine",
      path: "/termine",
      links: [
        buildCalendarAlternateLink(
          "/ics/all.ics",
          "Vereinskalender",
          "https://example.com",
        ),
      ],
    });
    expect(head.links?.[0]).toEqual({
      rel: "canonical",
      href: "https://vcmuellheim.de/termine",
    });
    expect(head.links?.[1]?.rel).toBe("alternate");
    expect(head.links?.[1]?.type).toBe("text/calendar");
  });
});

describe("pageTitle", () => {
  it("uses club name alone for the homepage title", () => {
    expect(pageTitle("Volleyballclub Müllheim e.V.")).toBe(
      "Volleyballclub Müllheim e.V.",
    );
    expect(pageTitle("News")).toBe("News | VC Müllheim");
  });
});

describe("JSON-LD escaping", () => {
  it("escapes less-than for script safety", () => {
    expect(escapeJsonLd("</script><script>alert(1)")).toBe(
      "\\u003c/script>\\u003cscript>alert(1)",
    );
    expect(jsonLdScriptPayload({ html: "<b>x</b>" })).not.toContain("<");
  });
});

describe("buildSportsOrganizationJsonLd", () => {
  it("includes public club fields, sport, social links, and association", () => {
    const json = buildSportsOrganizationJsonLd();
    expect(json["@type"]).toBe("SportsOrganization");
    expect(json.email).toBe("info@vcmuellheim.de");
    expect(json.url).toBe("https://vcmuellheim.de");
    expect(json.logo).toContain("logo-366273-500.png");
    expect(json.sport).toBe("Volleyball");
    expect(json.sameAs).toEqual([
      "https://www.instagram.com/vcmuellheim/",
      "https://www.facebook.com/VCMuellheim/",
    ]);
    expect(json.memberOf).toMatchObject({
      "@type": "SportsOrganization",
      name: "Südbadischer Volleyball-Verband",
      alternateName: "SBVV",
    });
  });
});

describe("buildWebSiteJsonLd", () => {
  it("describes the site in German with the club as publisher", () => {
    const json = buildWebSiteJsonLd();
    expect(json["@type"]).toBe("WebSite");
    expect(json.inLanguage).toBe("de");
    expect(json.publisher["@type"]).toBe("SportsOrganization");
    expect(json.publisher.name).toBe("Volleyballclub Müllheim e.V.");
  });
});

describe("buildBreadcrumbListJsonLd", () => {
  it("builds absolute breadcrumb items", () => {
    const json = buildBreadcrumbListJsonLd(
      [
        { name: "Startseite", path: "/" },
        { name: "News", path: "/news" },
        { name: "Artikel", path: "/news/abc" },
      ],
      "https://example.com",
    );
    expect(json["@type"]).toBe("BreadcrumbList");
    expect(json.itemListElement).toHaveLength(3);
    expect(json.itemListElement[2]).toMatchObject({
      position: 3,
      name: "Artikel",
      item: "https://example.com/news/abc",
    });
  });
});

describe("buildNewsArticleJsonLd", () => {
  it("includes required NewsArticle fields and optional image/modified", () => {
    const withImage = buildNewsArticleJsonLd({
      headline: "Titel",
      datePublished: "2026-01-01T00:00:00.000Z",
      dateModified: "2026-01-02T00:00:00.000Z",
      imageUrl: "https://media.example.com/a.webp",
      path: "/news/11111111-1111-1111-1111-111111111111",
      baseUrl: "https://example.com",
    });
    expect(withImage["@type"]).toBe("NewsArticle");
    expect(withImage.inLanguage).toBe("de");
    expect(withImage.image).toBe("https://media.example.com/a.webp");
    expect(withImage.dateModified).toBe("2026-01-02T00:00:00.000Z");
    expect(withImage.publisher["@type"]).toBe("SportsOrganization");

    const withoutOptional = buildNewsArticleJsonLd({
      headline: "Titel",
      datePublished: "2026-01-01T00:00:00.000Z",
      path: "/news/11111111-1111-1111-1111-111111111111",
    });
    expect(withoutOptional).not.toHaveProperty("image");
    expect(withoutOptional).not.toHaveProperty("dateModified");
  });
});

describe("buildSportsTeamJsonLd", () => {
  it("includes league, coaches, and training venue", () => {
    const json = buildSportsTeamJsonLd({
      name: "Team A",
      path: "/teams/team-a",
      description: "Beschreibung",
      league: "Beispiel Liga",
      coaches: [{ name: "Coach A", email: "coach-a@example.com" }],
      locations: [
        {
          name: "Sporthalle Nord",
          street: "Musterweg 1",
          postal: "79379",
          city: "Müllheim",
        },
      ],
      baseUrl: "https://example.com",
    });
    expect(json["@type"]).toBe("SportsTeam");
    expect(json.sport).toBe("Volleyball");
    expect(json.parentOrganization.name).toBe("Volleyballclub Müllheim e.V.");
    expect(json.memberOf).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: "Volleyballclub Müllheim e.V." }),
        expect.objectContaining({ name: "Beispiel Liga" }),
      ]),
    );
    expect(json.coach).toMatchObject({
      "@type": "Person",
      name: "Coach A",
      email: "coach-a@example.com",
    });
    expect(json.location).toMatchObject({
      "@type": "Place",
      name: "Sporthalle Nord",
      address: {
        "@type": "PostalAddress",
        streetAddress: "Musterweg 1",
        addressLocality: "Müllheim",
        postalCode: "79379",
        addressCountry: "DE",
      },
    });
  });
});

describe("buildSportsEventJsonLd", () => {
  it("includes teams and structured venue address", () => {
    const json = buildSportsEventJsonLd({
      name: "Team A vs Team B",
      startDate: "2026-03-10T18:00:00.000Z",
      locationName: "Sporthalle Nord",
      locationStreet: "Musterweg 1",
      locationPostal: "79379",
      locationCity: "Müllheim",
      homeTeamName: "Team A",
      awayTeamName: "Team B",
      url: "https://example.com/termine",
    });
    expect(json["@type"]).toBe("SportsEvent");
    expect(json.startDate).toBe("2026-03-10T18:00:00.000Z");
    expect(json.homeTeam).toEqual({ "@type": "SportsTeam", name: "Team A" });
    expect(json.awayTeam).toEqual({ "@type": "SportsTeam", name: "Team B" });
    expect(json.location).toMatchObject({
      "@type": "Place",
      name: "Sporthalle Nord",
      address: {
        streetAddress: "Musterweg 1",
        postalCode: "79379",
        addressLocality: "Müllheim",
      },
    });
  });

  it("supports competitor list for club events", () => {
    const json = buildSportsEventJsonLd({
      name: "Turnier",
      startDate: "2026-04-01T09:00:00.000Z",
      locationName: "Halle",
      competitorNames: ["Team A", "Team B"],
      url: "https://example.com/termine/1",
    });
    expect(json.competitor).toEqual([
      { "@type": "SportsTeam", name: "Team A" },
      { "@type": "SportsTeam", name: "Team B" },
    ]);
  });
});

describe("discovery links", () => {
  it("advertises RSS and llms.txt", () => {
    const links = buildSiteDiscoveryLinks("https://example.com");
    expect(links).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          rel: "alternate",
          type: "application/rss+xml",
          href: "https://example.com/rss.xml",
        }),
        expect.objectContaining({
          rel: "alternate",
          type: "text/plain",
          href: "https://example.com/llms.txt",
        }),
      ]),
    );
  });
});
