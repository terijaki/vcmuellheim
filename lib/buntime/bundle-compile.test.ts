import { describe, expect, it } from "bun:test";
import { BUN_VERSION } from "@utils/buntime";
import {
  assertLocalBunMatchesPinnedVersion,
  compiledLambdaEntrySource,
  readLocalBunVersion,
} from "./bundle-compile";

describe("assertLocalBunMatchesPinnedVersion", () => {
  it("accepts the pinned Bun version", () => {
    expect(() =>
      assertLocalBunMatchesPinnedVersion(BUN_VERSION, BUN_VERSION),
    ).not.toThrow();
  });

  it("fails when the local Bun version does not match the pin", () => {
    expect(() =>
      assertLocalBunMatchesPinnedVersion("0.0.0", BUN_VERSION),
    ).toThrow(
      `Bun compile requires bun ${BUN_VERSION} (pinned for Lambda packaging), but \`bun --version\` reported 0.0.0`,
    );
  });
});

describe("readLocalBunVersion", () => {
  it("reports the Bun on PATH", () => {
    expect(readLocalBunVersion()).toBe(BUN_VERSION);
  });
});

describe("compiledLambdaEntrySource", () => {
  it("catches Runtime API loop failures and exits like the layer runtime", () => {
    const source = compiledLambdaEntrySource(
      "/tmp/handler.ts",
      "/tmp/runtime.ts",
    );
    expect(source).toContain(
      "startCompiledLambdaRuntime(handler).catch((error: unknown) => {",
    );
    expect(source).toContain("console.error(error);");
    expect(source).toContain("process.exit(1);");
    expect(source).not.toContain("void startCompiledLambdaRuntime(handler);");
  });
});
