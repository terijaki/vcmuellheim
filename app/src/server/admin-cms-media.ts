import {
  isAllowedMediaS3Key,
  isUnsafeMediaS3Key,
} from "@/lib/media/image-processing";
import type { ApiKeyScope } from "./api-keys.server";

export const CMS_NEWS_S3_PREFIX = "news/" as const;
export const CMS_TEAMS_S3_PREFIX = "teams/" as const;

export type CmsMediaUploadFolder = "news" | "teams";

export function cmsMediaScopeForFolder(
  folder: CmsMediaUploadFolder,
): ApiKeyScope {
  return folder;
}

export function validateCmsMediaS3KeysUnderPrefix(
  keys: string[],
  prefix: typeof CMS_NEWS_S3_PREFIX | typeof CMS_TEAMS_S3_PREFIX,
): string | null {
  for (const key of keys) {
    if (isUnsafeMediaS3Key(key)) {
      return "Invalid S3 key";
    }
    if (!key.startsWith(prefix)) {
      return `Each key must be under the ${prefix} prefix`;
    }
    if (!isAllowedMediaS3Key(key)) {
      return "Invalid S3 key";
    }
  }
  return null;
}

export function validateNewsGalleryS3Keys(keys: string[]): string | null {
  return validateCmsMediaS3KeysUnderPrefix(keys, CMS_NEWS_S3_PREFIX);
}

export function validateTeamPictureS3Keys(keys: string[]): string | null {
  return validateCmsMediaS3KeysUnderPrefix(keys, CMS_TEAMS_S3_PREFIX);
}

export function resolveCmsMediaFolderFromS3Key(
  s3Key: string,
): CmsMediaUploadFolder | null {
  if (isUnsafeMediaS3Key(s3Key)) {
    return null;
  }
  if (s3Key.startsWith(CMS_NEWS_S3_PREFIX) && isAllowedMediaS3Key(s3Key)) {
    return "news";
  }
  if (s3Key.startsWith(CMS_TEAMS_S3_PREFIX) && isAllowedMediaS3Key(s3Key)) {
    return "teams";
  }
  return null;
}
