import "@mantine/core/styles.css";
import "@mantine/dates/styles.css";
import "@mantine/dropzone/styles.css";
import "@mantine/notifications/styles.css";
import "@mantine/tiptap/styles.css";
import "../globals.css";
import {
  ColorSchemeScript,
  MantineProvider,
  mantineHtmlProps,
} from "@mantine/core";
import { DatesProvider } from "@mantine/dates";
import { Notifications } from "@mantine/notifications";
import { Club } from "@project.config";
import * as Sentry from "@sentry/tanstackstart-react";
import { QueryClientProvider } from "@tanstack/react-query";
import {
  createRootRouteWithContext,
  HeadContent,
  Outlet,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import dayjs from "dayjs";
import "dayjs/locale/de";
import { useEffect } from "react";
import type { RouterContext } from "../router";
import { resolveRootSessionFn } from "../server/functions/session";
import type { AdminSessionUser } from "../server/functions/session-utils";
import { theme } from "../lib/theme";

dayjs.locale("de");

import {
  buildSiteDiscoveryLinks,
  buildSportsOrganizationJsonLd,
  buildWebSiteJsonLd,
  DEFAULT_OG_IMAGE,
  DEFAULT_SITE_DESCRIPTION,
  jsonLdScriptPayload,
} from "../utils/seo";

export const Route = createRootRouteWithContext<RouterContext>()({
  beforeLoad: async (): Promise<{ session: AdminSessionUser | null }> => {
    return resolveRootSessionFn();
  },
  head: () => ({
    meta: [
      { title: Club.name },
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { name: "theme-color", content: "#366273" },
      { name: "description", content: DEFAULT_SITE_DESCRIPTION },
      { name: "robots", content: "index, follow" },
      { property: "og:type", content: "website" },
      { property: "og:title", content: Club.name },
      { property: "og:description", content: DEFAULT_SITE_DESCRIPTION },
      { property: "og:site_name", content: Club.name },
      { property: "og:image", content: DEFAULT_OG_IMAGE },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: Club.name },
      { name: "twitter:description", content: DEFAULT_SITE_DESCRIPTION },
      { name: "twitter:image", content: DEFAULT_OG_IMAGE },
    ],
    links: [
      {
        rel: "icon",
        href: "/assets/logos/logo-366273-250.png",
        type: "image/png",
      },
      {
        rel: "icon",
        href: "/assets/logos/logo-363B40-250.png",
        type: "image/png",
        media: "(prefers-color-scheme: dark)",
      },
      { rel: "apple-touch-icon", href: "/assets/logos/logo-366273-500.png" },
      { rel: "manifest", href: "/assets/manifest.webmanifest" },
      ...buildSiteDiscoveryLinks(),
    ],
    scripts: [
      {
        type: "application/ld+json",
        children: jsonLdScriptPayload(buildSportsOrganizationJsonLd()),
      },
      {
        type: "application/ld+json",
        children: jsonLdScriptPayload(buildWebSiteJsonLd()),
      },
    ],
  }),
  component: RootDocument,
  errorComponent: RootErrorComponent,
  notFoundComponent: () => (
    <html lang="de" {...mantineHtmlProps}>
      <head>
        <HeadContent />
      </head>
      <body>
        <div style={{ padding: "2rem", fontFamily: "system-ui" }}>
          <h1>404 – Seite nicht gefunden</h1>
        </div>
        <Scripts />
      </body>
    </html>
  ),
});

function RootErrorComponent({ error }: ErrorComponentProps) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <html lang="de" {...mantineHtmlProps}>
      <head>
        <HeadContent />
      </head>
      <body>
        <div style={{ padding: "2rem", fontFamily: "system-ui" }}>
          <h1>Fehler</h1>
          <p>{error instanceof Error ? error.message : String(error)}</p>
        </div>
        <Scripts />
      </body>
    </html>
  );
}

function RootDocument() {
  const { queryClient } = Route.useRouteContext();

  return (
    <html lang="de" {...mantineHtmlProps}>
      <head>
        <ColorSchemeScript />
        <HeadContent />
      </head>
      <body>
        <QueryClientProvider client={queryClient}>
          <MantineProvider theme={theme}>
            <DatesProvider
              settings={{
                locale: "de",
                firstDayOfWeek: 1,
                consistentWeeks: true,
              }}
            >
              <Notifications />
              <Outlet />
            </DatesProvider>
          </MantineProvider>
        </QueryClientProvider>
        <Scripts />
      </body>
    </html>
  );
}
