/**
 * HTTP adapter for programmatic CMS media upload and processing.
 */

import { z } from "zod";
import {
  cmsMediaScopeForFolder,
  resolveCmsMediaFolderFromS3Key,
  type CmsMediaUploadFolder,
} from "../../admin-cms-media";
import { isCmsNewsImageContentType } from "../../admin-news-images";
import {
  handleGetPresignedUrl,
  handleProcessMediaImage,
} from "../upload.server";
import {
  errorResponse,
  invalidBodyResponse,
  json,
  readJsonBody,
  requireApiKeyScope,
} from "./http.server";

const PRESIGNED_UPLOAD_EXPIRES_SECONDS = 300;

const mediaUploadUrlBodySchema = z.object({
  filename: z.string().trim().min(1, "filename is required"),
  contentType: z
    .string()
    .min(1)
    .refine(isCmsNewsImageContentType, { message: "Unsupported content type" }),
  folder: z.enum(["news", "teams"]).optional().default("news"),
});

const mediaProcessBodySchema = z.object({
  s3Key: z.string().min(1),
});

function invalidS3KeyResponse(message: string, path = "s3Key"): Response {
  return errorResponse(400, "invalid", message, {
    details: [{ path, message }],
  });
}

async function requireUploadScope(
  request: Request,
  folder: CmsMediaUploadFolder,
): Promise<Response | null> {
  return requireApiKeyScope(request, cmsMediaScopeForFolder(folder));
}

export async function mediaUploadUrlApi(request: Request): Promise<Response> {
  const body = await readJsonBody(request);
  if (!body.ok) return errorResponse(400, "invalid", "Invalid JSON body");

  const parsed = mediaUploadUrlBodySchema.safeParse(body.raw);
  if (!parsed.success) return invalidBodyResponse(parsed.error);

  const folder = parsed.data.folder;
  const denied = await requireUploadScope(request, folder);
  if (denied) return denied;

  try {
    const result = await handleGetPresignedUrl({
      filename: parsed.data.filename,
      contentType: parsed.data.contentType,
      folder,
    });
    return json({
      uploadUrl: result.uploadUrl,
      key: result.key,
      expiresIn: PRESIGNED_UPLOAD_EXPIRES_SECONDS,
    });
  } catch (error) {
    console.error(error);
    return errorResponse(500, "internal", "Failed to create upload URL");
  }
}

export async function mediaProcessApi(request: Request): Promise<Response> {
  const body = await readJsonBody(request);
  if (!body.ok) return errorResponse(400, "invalid", "Invalid JSON body");

  const parsed = mediaProcessBodySchema.safeParse(body.raw);
  if (!parsed.success) return invalidBodyResponse(parsed.error);

  const folder = resolveCmsMediaFolderFromS3Key(parsed.data.s3Key);
  if (!folder) {
    return invalidS3KeyResponse(
      "s3Key must start with news/ or teams/ and use a valid path",
    );
  }

  const denied = await requireApiKeyScope(
    request,
    cmsMediaScopeForFolder(folder),
  );
  if (denied) return denied;

  try {
    await handleProcessMediaImage(parsed.data.s3Key);
    return json({ ok: true as const });
  } catch (error) {
    console.error(error);
    return errorResponse(500, "internal", "Failed to process image");
  }
}
