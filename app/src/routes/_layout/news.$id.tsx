import { Card, Center, Stack, Typography } from "@mantine/core";
import { createFileRoute, notFound } from "@tanstack/react-router";
import ImageGallery from "@webapp/components/ImageGallery";
import PageWithHeading from "@webapp/components/layout/PageWithHeading";
import SharingButton from "@webapp/components/SharingButton";
import { getNewsByIdFn } from "@/app/src/server/functions/news";
import { getFileUrlsFn } from "@/app/src/server/functions/upload";
import {
  buildBreadcrumbListJsonLd,
  buildNewsArticleJsonLd,
  buildRouteHead,
  jsonLdScriptPayload,
} from "@webapp/utils/seo";
import { z } from "zod";

export const Route = createFileRoute("/_layout/news/$id")({
  loader: async ({ params }) => {
    if (!z.uuid().safeParse(params.id).success) {
      throw notFound();
    }
    const article = await getNewsByIdFn({ data: { id: params.id } });
    if (!article || article.status !== "published") {
      throw notFound();
    }
    let imageUrls: string[] = [];
    if (article.imageS3Keys && article.imageS3Keys.length > 0) {
      try {
        imageUrls = await getFileUrlsFn({
          data: { s3Keys: article.imageS3Keys },
        });
      } catch {
        imageUrls = [];
      }
    }
    return { article, imageUrls };
  },
  head: ({ loaderData }) => {
    if (!loaderData?.article) {
      return {};
    }
    const { article, imageUrls } = loaderData;
    const description =
      article.excerpt?.trim() ||
      article.content
        .replace(/<[^>]+>/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 160);
    const path = `/news/${article.id}`;
    const imageUrl = imageUrls[0];
    const newsArticle = buildNewsArticleJsonLd({
      headline: article.title,
      datePublished: article.createdAt,
      dateModified: article.updatedAt,
      imageUrl,
      path,
    });
    const breadcrumbs = buildBreadcrumbListJsonLd([
      { name: "Startseite", path: "/" },
      { name: "News", path: "/news" },
      { name: article.title, path },
    ]);

    return buildRouteHead({
      title: article.title,
      description: description || `News: ${article.title}`,
      path,
      ogType: "article",
      imageUrl,
      publishedTime: article.createdAt,
      modifiedTime: article.updatedAt,
      scripts: [
        {
          type: "application/ld+json",
          children: jsonLdScriptPayload(newsArticle),
        },
        {
          type: "application/ld+json",
          children: jsonLdScriptPayload(breadcrumbs),
        },
      ],
    });
  },
  component: RouteComponent,
});

function RouteComponent() {
  const { article, imageUrls } = Route.useLoaderData();

  return (
    <PageWithHeading title={article.title} date={new Date(article.createdAt)}>
      <Stack>
        <Card>
          <Stack>
            <Typography>
              <div dangerouslySetInnerHTML={{ __html: article.content }} />
            </Typography>
            <ImageGallery images={imageUrls} />
          </Stack>
        </Card>

        <Center my="md">
          <SharingButton label={"Beitrag teilen"} />
        </Center>
      </Stack>
    </PageWithHeading>
  );
}
