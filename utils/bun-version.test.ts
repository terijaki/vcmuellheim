import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "bun:test";
import {
  assertCanonicalBunVersion,
  readBunVersionFile,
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

function writeSetupBunWorkflow(
  root: string,
  withBlock: string,
  fileName = "ci.yml",
): void {
  const workflowsDir = join(root, ".github", "workflows");
  mkdirSync(workflowsDir, { recursive: true });
  writeFileSync(
    join(workflowsDir, fileName),
    [
      "jobs:",
      "  build:",
      "    steps:",
      "      - uses: oven-sh/setup-bun@v2",
      "        with:",
      `          ${withBlock}`,
      "",
    ].join("\n"),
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

  it("reads the exact pin from .bun-version", () => {
    const text = readFileSync(join(repoRoot, ".bun-version"), "utf8");
    expect(readBunVersionFile(text)).toBe("1.5.0");
    expect(text.endsWith("\n")).toBe(true);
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
      writeSetupBunWorkflow(root, "bun-version-file: .bun-version");
      expect(() => assertCanonicalBunVersion(root)).not.toThrow();
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("fails when .bun-version is missing", () => {
    const canonical = readCanonicalBunVersion(
      readFileSync(join(repoRoot, "package.json"), "utf8"),
    );
    const root = mkdtempSync(join(tmpdir(), "bun-version-missing-"));
    try {
      writeFileSync(
        join(root, "package.json"),
        `{"packageManager":"bun@${canonical}"}\n`,
      );

      expect(() => assertCanonicalBunVersion(root)).toThrow(/\.bun-version/);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("fails when .bun-version disagrees with packageManager", () => {
    const canonical = readCanonicalBunVersion(
      readFileSync(join(repoRoot, "package.json"), "utf8"),
    );
    const drifted = bumpPatch(canonical);
    const root = mkdtempSync(join(tmpdir(), "bun-version-file-drift-"));
    try {
      writeFixture(root, canonical, drifted);

      expect(() => assertCanonicalBunVersion(root)).toThrow(
        new RegExp(
          `\\.bun-version \\(${drifted}\\) must match package\\.json packageManager \\(bun@${canonical}\\)`,
        ),
      );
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
      writeFixture(root, canonical, canonical);
      writeFileSync(join(root, "Dockerfile"), `FROM oven/bun:${drifted}\n`);
      writeFileSync(join(root, ".tool-versions"), `bun ${drifted}\n`);
      writeFileSync(
        join(root, "package-deps.json"),
        `{"devDependencies":{"@types/bun":"${drifted}"}}\n`,
      );
      writeFileSync(
        join(root, "runtime.ts"),
        `export const BUN_VERSION = "${drifted}" as const;\n`,
      );
      writeFileSync(join(root, "ci.yml"), `bun-version: "${drifted}"\n`);
      writeFileSync(
        join(root, "release.txt"),
        `https://github.com/oven-sh/bun/releases/download/bun-v${drifted}/bun-linux-x64.zip\n`,
      );
      writeSetupBunWorkflow(root, "bun-version-file: .bun-version");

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
      expect(message).toContain(`.tool-versions:1 pins ${drifted}`);
      expect(message).toContain(`package-deps.json:1 pins ${drifted}`);
      expect(message).toContain(`runtime.ts:1 pins ${drifted}`);
      expect(message).toContain(`ci.yml:1 pins ${drifted}`);
      expect(message).toContain(`release.txt:1 pins ${drifted}`);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("fails when a setup-bun step hardcodes bun-version", () => {
    const canonical = readCanonicalBunVersion(
      readFileSync(join(repoRoot, "package.json"), "utf8"),
    );
    const root = mkdtempSync(join(tmpdir(), "bun-version-setup-hardcoded-"));
    try {
      writeFixture(root, canonical, canonical);
      writeSetupBunWorkflow(root, `bun-version: "${canonical}"`);

      expect(() => assertCanonicalBunVersion(root)).toThrow(
        /bun-version-file: \.bun-version/,
      );
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("fails when a setup-bun step omits bun-version-file", () => {
    const canonical = readCanonicalBunVersion(
      readFileSync(join(repoRoot, "package.json"), "utf8"),
    );
    const root = mkdtempSync(join(tmpdir(), "bun-version-setup-missing-"));
    try {
      writeFixture(root, canonical, canonical);
      const workflowsDir = join(root, ".github", "workflows");
      mkdirSync(workflowsDir, { recursive: true });
      writeFileSync(
        join(workflowsDir, "ci.yml"),
        [
          "jobs:",
          "  build:",
          "    steps:",
          "      - uses: oven-sh/setup-bun@v2",
          "      - run: bun --version",
          "",
        ].join("\n"),
      );

      expect(() => assertCanonicalBunVersion(root)).toThrow(
        /must set bun-version-file: \.bun-version/,
      );
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("fails when .cursor/environment.json pins a different Bun version", () => {
    const canonical = readCanonicalBunVersion(
      readFileSync(join(repoRoot, "package.json"), "utf8"),
    );
    const drifted = bumpPatch(canonical);
    const root = mkdtempSync(join(tmpdir(), "bun-version-env-drift-"));
    try {
      writeFixture(root, canonical, canonical);
      writeSetupBunWorkflow(root, "bun-version-file: .bun-version");
      mkdirSync(join(root, ".cursor"), { recursive: true });
      writeFileSync(
        join(root, ".cursor", "environment.json"),
        `{"bun":"${drifted}"}\n`,
      );

      expect(() => assertCanonicalBunVersion(root)).toThrow(
        /\.cursor\/environment\.json/,
      );
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("accepts .cursor/environment.json when its Bun version matches", () => {
    const canonical = readCanonicalBunVersion(
      readFileSync(join(repoRoot, "package.json"), "utf8"),
    );
    const root = mkdtempSync(join(tmpdir(), "bun-version-env-match-"));
    try {
      writeFixture(root, canonical, canonical);
      writeSetupBunWorkflow(root, "bun-version-file: .bun-version");
      mkdirSync(join(root, ".cursor"), { recursive: true });
      writeFileSync(
        join(root, ".cursor", "environment.json"),
        `{"bun":"${canonical}","install":"bun install"}\n`,
      );

      expect(() => assertCanonicalBunVersion(root)).not.toThrow();
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("keeps .bun-version, packageManager, workflows, and environment config in sync", () => {
    expect(() => assertCanonicalBunVersion(repoRoot)).not.toThrow();
  });
});
