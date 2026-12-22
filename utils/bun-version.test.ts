import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "bun:test";
import {
  assertCanonicalBunVersion,
  readCanonicalBunVersion,
} from "./bun-version.ts";

const repoRoot = join(import.meta.dirname, "..");

function bumpPatch(version: string): string {
  const parts = version.split(".");
  const patch = parts[2];
  if (patch === undefined) {
    throw new Error(`expected major.minor.patch, received ${version}`);
  }
  parts[2] = String(Number(patch) + 1);
  return parts.join(".");
}

function writeFixture(root: string, canonical: string, pinned: string): void {
  writeFileSync(
    join(root, "package.json"),
    `{"packageManager":"bun@${canonical}"}\n`,
  );
  writeFileSync(join(root, "Dockerfile"), `FROM oven/bun:${pinned}\n`);
  writeFileSync(join(root, ".bun-version"), `${pinned}\n`);
  writeFileSync(join(root, ".tool-versions"), `bun ${pinned}\n`);
  writeFileSync(
    join(root, "package-deps.json"),
    `{"devDependencies":{"@types/bun":"${pinned}"}}\n`,
  );
  writeFileSync(
    join(root, "runtime.ts"),
    `export const BUN_VERSION = "${pinned}" as const;\n`,
  );
  writeFileSync(join(root, "ci.yml"), `bun-version: "${pinned}"\n`);
  writeFileSync(
    join(root, "release.txt"),
    `https://github.com/oven-sh/bun/releases/download/bun-v${pinned}/bun-linux-x64.zip\n`,
  );
}

describe("canonical Bun version", () => {
  it("reads the exact pin from package.json packageManager", () => {
    const text = readFileSync(join(repoRoot, "package.json"), "utf8");
    const packageJson = JSON.parse(text) as { packageManager: string };

    expect(packageJson.packageManager).toBe(
      `bun@${readCanonicalBunVersion(text)}`,
    );
  });

  it("names package.json when packageManager is not an exact Bun pin", () => {
    expect(() =>
      readCanonicalBunVersion(`{"packageManager":"npm@10.9.2"}`),
    ).toThrow(/Canonical file: package\.json/);
  });

  it("accepts consumers that pin the package.json version", () => {
    const canonical = readCanonicalBunVersion(
      readFileSync(join(repoRoot, "package.json"), "utf8"),
    );
    const root = mkdtempSync(join(tmpdir(), "bun-version-match-"));
    try {
      writeFixture(root, canonical, canonical);
      expect(() => assertCanonicalBunVersion(root)).not.toThrow();
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("fails naming package.json when a hardcoded Bun version disagrees", () => {
    const canonical = readCanonicalBunVersion(
      readFileSync(join(repoRoot, "package.json"), "utf8"),
    );
    const drifted = bumpPatch(canonical);
    const root = mkdtempSync(join(tmpdir(), "bun-version-drift-"));
    try {
      writeFixture(root, canonical, drifted);

      let message = "";
      try {
        assertCanonicalBunVersion(root);
      } catch (error) {
        if (!(error instanceof Error)) {
          throw error;
        }
        message = error.message;
      }

      expect(message).toContain("Canonical file: package.json");
      expect(message).toContain(`bun@${canonical}`);
      expect(message).toContain(`Dockerfile:1 pins ${drifted}`);
      expect(message).toContain(`.bun-version:1 pins ${drifted}`);
      expect(message).toContain(`.tool-versions:1 pins ${drifted}`);
      expect(message).toContain(`package-deps.json:1 pins ${drifted}`);
      expect(message).toContain(`runtime.ts:1 pins ${drifted}`);
      expect(message).toContain(`ci.yml:1 pins ${drifted}`);
      expect(message).toContain(`release.txt:1 pins ${drifted}`);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("matches every hardcoded Bun version in this repo to package.json", () => {
    expect(() => assertCanonicalBunVersion(repoRoot)).not.toThrow();
  });
});
