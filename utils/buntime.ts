import { readFileSync } from "node:fs";
import { join } from "node:path";
import { readCanonicalBunVersion } from "./bun-version.ts";

/** Bun version from package.json `packageManager`, for CDK bundling image tagging. */
export const BUN_VERSION = readCanonicalBunVersion(
  readFileSync(join(import.meta.dirname, "..", "package.json"), "utf8"),
);

/** CDK bundling image. Local `tryBundle` must succeed so Docker is never started. */
export const BUN_DOCKER_IMAGE = `oven/bun:${BUN_VERSION}` as const;

/**
 * Explicit `bun build --compile` target for Lambda binaries.
 * Pinning this keeps the output Linux x64 even when CDK synth runs on another host.
 */
export const BUN_LAMBDA_COMPILE_TARGET = "bun-linux-x64" as const;
