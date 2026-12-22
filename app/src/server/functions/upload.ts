/**
 * Upload server functions — replaces lib/trpc/routers/upload.ts
 */

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireAuthMiddleware, sessionMiddleware } from "../../middleware";
import {
  handleGetFileUrl,
  handleGetFileUrls,
  handleGetPresignedUrl,
  handleProcessMediaImage,
} from "./upload.server";

export const getFileUrlFn = createServerFn()
  .middleware([sessionMiddleware])
  .validator(z.object({ s3Key: z.string() }))
  .handler(async ({ data, context }) =>
    handleGetFileUrl(data.s3Key, { authenticated: context.session !== null }),
  );

export const getFileUrlsFn = createServerFn()
  .middleware([sessionMiddleware])
  .validator(z.object({ s3Keys: z.array(z.string()).optional().default([]) }))
  .handler(async ({ data, context }) =>
    handleGetFileUrls(data.s3Keys, { authenticated: context.session !== null }),
  );

export const getPresignedUrlFn = createServerFn()
  .middleware([requireAuthMiddleware])
  .validator(
    z.object({
      filename: z.string(),
      contentType: z.string(),
      folder: z
        .enum(["sponsors", "teams", "members", "news", "media"])
        .default("media"),
    }),
  )
  .handler(async ({ data }) => handleGetPresignedUrl(data));

export const processMediaImageFn = createServerFn()
  .middleware([requireAuthMiddleware])
  .validator(z.object({ s3Key: z.string() }))
  .handler(async ({ data }) => handleProcessMediaImage(data.s3Key));
