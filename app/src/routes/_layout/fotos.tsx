import {
  AspectRatio,
  Box,
  Card,
  Loader,
  SimpleGrid,
  Stack,
  Text,
} from "@mantine/core";
import { useInViewport } from "@mantine/hooks";
import { createFileRoute } from "@tanstack/react-router";
import PageWithHeading from "@webapp/components/layout/PageWithHeading";
import ResponsiveImage from "@webapp/components/ResponsiveImage";
import { getGalleryImagesFn } from "@webapp/server/functions/news";
import { buildRouteHead } from "@webapp/utils/seo";
import { useEffect, useMemo } from "react";
import { useGalleryImages } from "@/app/src/hooks/dataQueries";

export const Route = createFileRoute("/_layout/fotos")({
  loader: async () => {
    const page = await getGalleryImagesFn({
      data: { limit: 20, format: "urls" },
    });
    return { initialImages: page.images, nextCursor: page.nextCursor };
  },
  head: () =>
    buildRouteHead({
      title: "Fotogalerie",
      description:
        "Fotos aus Training, Spielbetrieb und Vereinsleben des VC Müllheim.",
      path: "/fotos",
    }),
  component: RouteComponent,
});

function RouteComponent() {
  const { initialImages, nextCursor } = Route.useLoaderData();
  const {
    data,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isLoading,
    isError,
  } = useGalleryImages({
    limit: 20,
    format: "urls",
    initialImages,
    initialNextCursor: nextCursor,
  });

  // Flatten all image URLs from all pages (already shuffled by server)
  const allImageUrls = useMemo(() => {
    if (!data?.pages) return [];

    const urls: string[] = [];
    for (const page of data.pages) {
      urls.push(...page.images);
    }

    // Remove duplicates while preserving order
    return [...new Set(urls)];
  }, [data]);

  // Infinite scroll logic using Mantine's useInViewport
  const { inViewport, ref: loaderRef } = useInViewport<HTMLDivElement>();
  useEffect(() => {
    if (inViewport && hasNextPage && !isFetchingNextPage) {
      fetchNextPage();
    }
  }, [inViewport, hasNextPage, isFetchingNextPage, fetchNextPage]);

  if (isLoading) {
    return (
      <PageWithHeading title="Fotogalerie">
        <Box p="xl">
          <Stack align="center" gap="md">
            <Loader size="lg" />
            <Text c="dimmed">Lade Fotos...</Text>
          </Stack>
        </Box>
      </PageWithHeading>
    );
  }

  if (isError) {
    return (
      <PageWithHeading title="Fotogalerie">
        <Box p="xl">
          <Text c="red" ta="center">
            Fehler beim Laden der Fotogalerie. Bitte versuche es später erneut.
          </Text>
        </Box>
      </PageWithHeading>
    );
  }

  if (allImageUrls.length === 0) {
    return (
      <PageWithHeading title="Fotogalerie">
        <Box p="xl">
          <Text c="dimmed" ta="center">
            Noch keine Fotos vorhanden.
          </Text>
        </Box>
      </PageWithHeading>
    );
  }

  return (
    <PageWithHeading title="Fotogalerie">
      <SimpleGrid
        cols={{ base: 1, xs: 2, sm: 3, md: 4, lg: 5 }}
        spacing="md"
        p="md"
      >
        {allImageUrls.map((imageUrl, index) => (
          <AspectRatio key={imageUrl} ratio={4 / 3}>
            <Card
              p={0}
              withBorder
              component="a"
              href={imageUrl}
              target="_blank"
            >
              <ResponsiveImage
                source={imageUrl}
                alt={`Galleryfoto ${index + 1}`}
              />
            </Card>
          </AspectRatio>
        ))}
      </SimpleGrid>

      {/* Loader sentinel for infinite scroll */}
      <Box ref={loaderRef} py="xl">
        {isFetchingNextPage && (
          <Stack align="center" gap="md">
            <Loader size="md" />
            <Text c="dimmed" size="sm">
              Lade weitere Fotos...
            </Text>
          </Stack>
        )}
        {!hasNextPage && allImageUrls.length > 0 && (
          <Text c="dimmed" ta="center" size="sm">
            Alle Fotos geladen ({allImageUrls.length} Bilder)
          </Text>
        )}
      </Box>
    </PageWithHeading>
  );
}
