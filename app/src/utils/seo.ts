import { Club, Instagram, SAMS } from "@project.config";

export const DEFAULT_SITE_DESCRIPTION =
  "Willkommen beim Volleyballclub Müllheim e.V. - Dein Volleyballverein für alle Altersklassen mit Damen-, Herren- und Jugendteams.";

export const DEFAULT_OG_IMAGE = `${Club.url}/assets/logos/logo-366273-500.png`;

/** Official public social profile URLs already linked from the site (do not invent). */
export const CLUB_SAME_AS = [
  `https://www.instagram.com/${Instagram.mainAccount}/`,
  "https://www.facebook.com/VCMuellheim/",
] as const;

/** Normalize a site path to an absolute canonical URL (no query string, no trailing slash except root). */
export function canonicalUrl(path: string, baseUrl: string = Club.url): string {
  const base = baseUrl.replace(/\/+$/, "");
  if (!path || path === "/") {
    return base;
  }
  const withLeading = path.startsWith("/") ? path : `/${path}`;
  const withoutTrailing = withLeading.replace(/\/+$/, "");
  return `${base}${withoutTrailing}`;
}

export function pageTitle(segment: string): string {
  if (!segment || segment === Club.name) {
    return Club.name;
  }
  return `${segment} | ${Club.shortName}`;
}

export type HeadLink = {
  rel: string;
  href: string;
  type?: string;
  title?: string;
  media?: string;
};

export type RouteHeadInput = {
  title: string;
  description?: string;
  path: string;
  robots?: string;
  scripts?: Array<{ type: string; children: string }>;
  links?: HeadLink[];
  baseUrl?: string;
  /** Open Graph type; defaults to `website`. Use `article` for news. */
  ogType?: "website" | "article";
  /** Absolute image URL for og:image / twitter:image. */
  imageUrl?: string;
  /** ISO-8601 published time for `article` OG type. */
  publishedTime?: string;
  /** ISO-8601 modified time for `article` OG type. */
  modifiedTime?: string;
};

export function buildRouteHead({
  title,
  description = DEFAULT_SITE_DESCRIPTION,
  path,
  robots,
  scripts,
  links,
  baseUrl,
  ogType = "website",
  imageUrl = DEFAULT_OG_IMAGE,
  publishedTime,
  modifiedTime,
}: RouteHeadInput) {
  const fullTitle = pageTitle(title);
  const url = canonicalUrl(path, baseUrl);
  return {
    meta: [
      { title: fullTitle },
      { name: "description", content: description },
      ...(robots ? [{ name: "robots", content: robots }] : []),
      { property: "og:type", content: ogType },
      { property: "og:title", content: fullTitle },
      { property: "og:description", content: description },
      { property: "og:url", content: url },
      { property: "og:image", content: imageUrl },
      ...(ogType === "article" && publishedTime
        ? [{ property: "article:published_time", content: publishedTime }]
        : []),
      ...(ogType === "article" && modifiedTime
        ? [{ property: "article:modified_time", content: modifiedTime }]
        : []),
      { name: "twitter:title", content: fullTitle },
      { name: "twitter:description", content: description },
      { name: "twitter:image", content: imageUrl },
    ],
    links: [{ rel: "canonical", href: url }, ...(links ?? [])],
    scripts,
  };
}

export function escapeJsonLd(value: string): string {
  return value.replace(/</g, "\\u003c");
}

export function jsonLdScriptPayload(data: unknown): string {
  return escapeJsonLd(JSON.stringify(data));
}

export function buildClubPublisherJsonLd() {
  return {
    "@type": "SportsOrganization" as const,
    name: Club.name,
    url: Club.url,
    logo: {
      "@type": "ImageObject" as const,
      url: DEFAULT_OG_IMAGE,
    },
  };
}

export function buildSportsOrganizationJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "SportsOrganization",
    name: Club.name,
    url: Club.url,
    logo: DEFAULT_OG_IMAGE,
    email: Club.email,
    sport: "Volleyball",
    address: {
      "@type": "PostalAddress",
      addressLocality: Club.city,
      postalCode: String(Club.postalCode),
      addressCountry: "DE",
    },
    sameAs: [...CLUB_SAME_AS],
    memberOf: {
      "@type": "SportsOrganization",
      name: SAMS.association.name,
      alternateName: SAMS.association.shortName,
    },
  };
}

export function buildWebSiteJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: Club.name,
    url: Club.url,
    inLanguage: "de",
    publisher: buildClubPublisherJsonLd(),
  };
}

export type BreadcrumbItem = {
  name: string;
  path: string;
};

export function buildBreadcrumbListJsonLd(
  items: BreadcrumbItem[],
  baseUrl?: string,
) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: canonicalUrl(item.path, baseUrl),
    })),
  };
}

export type NewsArticleJsonLdInput = {
  headline: string;
  datePublished: string;
  dateModified?: string;
  imageUrl?: string;
  path: string;
  baseUrl?: string;
};

export function buildNewsArticleJsonLd(article: NewsArticleJsonLdInput) {
  return {
    "@context": "https://schema.org",
    "@type": "NewsArticle",
    headline: article.headline,
    datePublished: article.datePublished,
    ...(article.dateModified ? { dateModified: article.dateModified } : {}),
    ...(article.imageUrl ? { image: article.imageUrl } : {}),
    url: canonicalUrl(article.path, article.baseUrl),
    inLanguage: "de",
    publisher: buildClubPublisherJsonLd(),
  };
}

export type SportsTeamCoachJsonLd = {
  name: string;
  email?: string;
};

export type SportsTeamLocationJsonLd = {
  name: string;
  street?: string;
  postal?: string;
  city?: string;
};

export type SportsTeamJsonLdInput = {
  name: string;
  path: string;
  description?: string;
  league?: string | null;
  coaches?: SportsTeamCoachJsonLd[];
  locations?: SportsTeamLocationJsonLd[];
  baseUrl?: string;
};

export function buildSportsTeamJsonLd(team: SportsTeamJsonLdInput) {
  const clubOrg = {
    "@type": "SportsOrganization" as const,
    name: Club.name,
    url: Club.url,
  };

  const memberOf = [
    clubOrg,
    ...(team.league
      ? [
          {
            "@type": "SportsOrganization" as const,
            name: team.league,
          },
        ]
      : []),
  ];

  const coaches =
    team.coaches
      ?.filter((coach) => coach.name.trim().length > 0)
      .map((coach) => ({
        "@type": "Person" as const,
        name: coach.name,
        ...(coach.email ? { email: coach.email } : {}),
      })) ?? [];

  const locations =
    team.locations
      ?.filter((location) => location.name.trim().length > 0)
      .map((location) => ({
        "@type": "Place" as const,
        name: location.name,
        ...(location.street || location.city || location.postal
          ? {
              address: {
                "@type": "PostalAddress" as const,
                ...(location.street ? { streetAddress: location.street } : {}),
                ...(location.city ? { addressLocality: location.city } : {}),
                ...(location.postal ? { postalCode: location.postal } : {}),
                addressCountry: "DE",
              },
            }
          : {}),
      })) ?? [];

  return {
    "@context": "https://schema.org",
    "@type": "SportsTeam",
    name: team.name,
    sport: "Volleyball",
    url: canonicalUrl(team.path, team.baseUrl),
    memberOf,
    parentOrganization: clubOrg,
    ...(team.description ? { description: team.description } : {}),
    ...(coaches.length > 0
      ? { coach: coaches.length === 1 ? coaches[0] : coaches }
      : {}),
    ...(locations.length > 0
      ? { location: locations.length === 1 ? locations[0] : locations }
      : {}),
  };
}

export type SportsEventJsonLdInput = {
  name: string;
  startDate: string;
  locationName?: string;
  locationStreet?: string;
  locationPostal?: string;
  locationCity?: string;
  homeTeamName?: string;
  awayTeamName?: string;
  /** Participating teams when the event is not a home/away match. */
  competitorNames?: string[];
  url: string;
};

export function buildSportsEventJsonLd(event: SportsEventJsonLdInput) {
  const hasAddress = Boolean(
    event.locationStreet || event.locationCity || event.locationPostal,
  );
  const location = event.locationName
    ? {
        "@type": "Place" as const,
        name: event.locationName,
        ...(hasAddress
          ? {
              address: {
                "@type": "PostalAddress" as const,
                ...(event.locationStreet
                  ? { streetAddress: event.locationStreet }
                  : {}),
                ...(event.locationCity
                  ? { addressLocality: event.locationCity }
                  : {}),
                ...(event.locationPostal
                  ? { postalCode: event.locationPostal }
                  : {}),
                addressCountry: "DE",
              },
            }
          : {}),
      }
    : undefined;

  const competitors =
    event.competitorNames
      ?.filter((name) => name.trim().length > 0)
      .map((name) => ({ "@type": "SportsTeam" as const, name })) ?? [];

  return {
    "@context": "https://schema.org",
    "@type": "SportsEvent",
    name: event.name,
    startDate: event.startDate,
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    eventStatus: "https://schema.org/EventScheduled",
    location,
    ...(event.homeTeamName
      ? {
          homeTeam: {
            "@type": "SportsTeam" as const,
            name: event.homeTeamName,
          },
        }
      : {}),
    ...(event.awayTeamName
      ? {
          awayTeam: {
            "@type": "SportsTeam" as const,
            name: event.awayTeamName,
          },
        }
      : {}),
    ...(competitors.length > 0 ? { competitor: competitors } : {}),
    organizer: {
      "@type": "SportsOrganization",
      name: Club.name,
      url: Club.url,
    },
    url: event.url,
  };
}

/** Site-wide alternate discovery links for RSS and llms.txt. */
export function buildSiteDiscoveryLinks(
  baseUrl: string = Club.url,
): HeadLink[] {
  return [
    {
      rel: "alternate",
      type: "application/rss+xml",
      title: `${Club.shortName} News`,
      href: canonicalUrl("/rss.xml", baseUrl),
    },
    {
      rel: "alternate",
      type: "text/plain",
      title: "llms.txt",
      href: canonicalUrl("/llms.txt", baseUrl),
    },
  ];
}

export function buildCalendarAlternateLink(
  icsPath: string,
  title: string,
  baseUrl: string = Club.url,
): HeadLink {
  return {
    rel: "alternate",
    type: "text/calendar",
    title,
    href: canonicalUrl(icsPath, baseUrl),
  };
}
