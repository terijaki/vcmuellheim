import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "bun:test";
import { readCanonicalBunVersion } from "./bun-version.ts";
import {
  BUN_DOCKER_IMAGE,
  BUN_LAMBDA_COMPILE_TARGET,
  BUN_LINUX_X64_RELEASE_URL,
  BUN_TIME_LAYER_SSM_NAME,
  BUN_VERSION,
} from "./buntime";

const repoRoot = join(import.meta.dirname, "..");

describe("Bun runtime version", () => {
  it("follows package.json packageManager for the layer image and release", () => {
    const version = readCanonicalBunVersion(
      readFileSync(join(repoRoot, "package.json"), "utf8"),
    );

    expect(BUN_VERSION).toBe(version);
    expect(BUN_DOCKER_IMAGE).toBe(`oven/bun:${version}`);
    expect(BUN_LINUX_X64_RELEASE_URL).toBe(
      `https://github.com/oven-sh/bun/releases/download/bun-v${version}/bun-linux-x64.zip`,
    );
  });

  it("pins the Lambda compile target so host OS cannot change the binary", () => {
    expect(BUN_LAMBDA_COMPILE_TARGET).toBe("bun-linux-x64");
  });

  it("keeps the account SSM parameter name", () => {
    expect(BUN_TIME_LAYER_SSM_NAME).toBe("/vcmuellheim/lambda/buntime-arn");
  });
});
