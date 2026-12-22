import type { News } from "@/lib/db/types";
import {
  CMS_NEWS_S3_PREFIX,
  validateNewsGalleryS3Keys,
} from "./admin-cms-media";
import { handleGetFileUrls } from "./functions/upload.server";
import { withNewsPublicUrl } from "./news-public-url";

export { validateNewsGalleryS3Keys };
export const NEWS_GALLERY_S3_PREFIX = CMS_NEWS_S3_PREFIX;

/** Raster and SVG types accepted by the admin news dropzone. */
export const CMS_NEWS_IMAGE_CONTENT_TYPES = [
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
  "image/svg+xml",
] as const;

export type CmsNewsImageContentType =
  (typeof CMS_NEWS_IMAGE_CONTENT_TYPES)[number];

export function isCmsNewsImageContentType(
  value: string,
): value is CmsNewsImageContentType {
  return (CMS_NEWS_IMAGE_CONTENT_TYPES as readonly string[]).includes(value);
}

export type AdminNewsArticleResponse = ReturnType<typeof withNewsPublicUrl> & {
  imageUrls: string[];
};

export async function toAdminNewsArticleResponse(
  origin: string,
  article: News,
): Promise<AdminNewsArticleResponse> {
  const withUrl = withNewsPublicUrl(origin, article);
  const keys = article.imageS3Keys ?? [];
  const imageUrls = keys.length > 0 ? await handleGetFileUrls(keys) : [];
  return { ...withUrl, imageUrls };
}
