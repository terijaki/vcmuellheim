import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "bun:test";
import { readCanonicalBunVersion } from "./bun-version.ts";
import {
  BUN_DOCKER_IMAGE,
  BUN_LAMBDA_COMPILE_TARGET,
  BUN_VERSION,
} from "./buntime";

const repoRoot = join(import.meta.dirname, "..");

describe("Bun runtime version", () => {
  it("follows package.json packageManager for the CDK bundling image", () => {
    const version = readCanonicalBunVersion(
      readFileSync(join(repoRoot, "package.json"), "utf8"),
    );

    expect(BUN_VERSION).toBe(version);
    expect(BUN_DOCKER_IMAGE).toBe(`oven/bun:${version}`);
  });

  it("pins the Lambda compile target so host OS cannot change the binary", () => {
    expect(BUN_LAMBDA_COMPILE_TARGET).toBe("bun-linux-x64");
  });
});
