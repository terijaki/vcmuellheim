import { Club, Instagram } from "@project.config";

export const DEFAULT_SITE_DESCRIPTION =
  "Willkommen beim Volleyballclub Müllheim e.V. - Dein Volleyballverein für alle Altersklassen mit Damen-, Herren- und Jugendteams.";

export const DEFAULT_OG_IMAGE = `${Club.url}/assets/logos/logo-366273-500.png`;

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

export type RouteHeadInput = {
  title: string;
  description?: string;
  path: string;
  robots?: string;
  scripts?: Array<{ type: string; children: string }>;
  baseUrl?: string;
};

export function buildRouteHead({
  title,
  description = DEFAULT_SITE_DESCRIPTION,
  path,
  robots,
  scripts,
  baseUrl,
}: RouteHeadInput) {
  const fullTitle = pageTitle(title);
  const url = canonicalUrl(path, baseUrl);
  return {
    meta: [
      { title: fullTitle },
      { name: "description", content: description },
      ...(robots ? [{ name: "robots", content: robots }] : []),
      { property: "og:title", content: fullTitle },
      { property: "og:description", content: description },
      { property: "og:url", content: url },
      { property: "og:image", content: DEFAULT_OG_IMAGE },
      { name: "twitter:title", content: fullTitle },
      { name: "twitter:description", content: description },
    ],
    links: [{ rel: "canonical", href: url }],
    scripts,
  };
}

export function escapeJsonLd(value: string): string {
  return value.replace(/</g, "\\u003c");
}

export function jsonLdScriptPayload(data: unknown): string {
  return escapeJsonLd(JSON.stringify(data));
}

export function buildSportsOrganizationJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "SportsOrganization",
    name: Club.name,
    url: Club.url,
    logo: DEFAULT_OG_IMAGE,
    email: Club.email,
    address: {
      "@type": "PostalAddress",
      addressLocality: Club.city,
      postalCode: String(Club.postalCode),
      addressCountry: "DE",
    },
    sameAs: [`https://www.instagram.com/${Instagram.mainAccount}/`],
  };
}

export type SportsEventJsonLdInput = {
  name: string;
  startDate: string;
  locationName?: string;
  url: string;
};

export function buildSportsEventJsonLd(event: SportsEventJsonLdInput) {
  return {
    "@context": "https://schema.org",
    "@type": "SportsEvent",
    name: event.name,
    startDate: event.startDate,
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    eventStatus: "https://schema.org/EventScheduled",
    location: event.locationName
      ? {
          "@type": "Place",
          name: event.locationName,
        }
      : undefined,
    organizer: {
      "@type": "SportsOrganization",
      name: Club.name,
      url: Club.url,
    },
    url: event.url,
  };
}
