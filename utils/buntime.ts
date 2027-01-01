import { readFileSync } from "node:fs";
import { join } from "node:path";
import { readCanonicalBunVersion } from "./bun-version.ts";

/** Bun version from package.json `packageManager`, for the Lambda layer and CDK image. */
export const BUN_VERSION = readCanonicalBunVersion(
  readFileSync(join(import.meta.dirname, "..", "package.json"), "utf8"),
);

/** Account-scoped SSM parameter holding the Bun Lambda runtime layer ARN. */
export const BUN_TIME_LAYER_SSM_NAME =
  "/vcmuellheim/lambda/buntime-arn" as const;

/** CDK bundling image. Local `tryBundle` must succeed so Docker is never started. */
export const BUN_DOCKER_IMAGE = `oven/bun:${BUN_VERSION}` as const;

/** Linux x64 Bun release zip used to build the Lambda layer (no Docker). */
export const BUN_LINUX_X64_RELEASE_URL =
  `https://github.com/oven-sh/bun/releases/download/bun-v${BUN_VERSION}/bun-linux-x64.zip` as const;

/**
 * Explicit `bun build --compile` target for Lambda binaries.
 * Pinning this keeps the output Linux x64 even when CDK synth runs on another host.
 */
export const BUN_LAMBDA_COMPILE_TARGET = "bun-linux-x64" as const;
