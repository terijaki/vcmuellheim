import { readdirSync, readFileSync } from "node:fs";
import { basename, extname, join, relative } from "node:path";

const SCANNED_EXTENSIONS = new Set([
  ".ts",
  ".tsx",
  ".js",
  ".mjs",
  ".cjs",
  ".yml",
  ".yaml",
  ".json",
  ".md",
  ".toml",
  ".sh",
  ".txt",
]);

const SCANNED_NAMES = new Set([
  "Dockerfile",
  "Containerfile",
  "bun.lock",
  ".bun-version",
  ".tool-versions",
]);

const SKIP_DIRECTORIES = new Set([
  "node_modules",
  ".git",
  ".output",
  "cdk.out",
  "coverage",
  "dist",
  ".turbo",
  "playwright-report",
  "test-results",
]);

type TextFile = {
  path: string;
  text: string;
};

type HardcodedBunVersion = {
  path: string;
  line: number;
  version: string;
};

function pinPatterns(): RegExp[] {
  return [
    /(?<![A-Za-z0-9_.-])bun@(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)/g,
    /oven\/bun:(\d+\.\d+\.\d+)/g,
    /(?<![A-Za-z0-9_.-])bun-v(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)/g,
    /"bun-types"\s*:\s*"((?:[\^~]|>=?)?\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)"/g,
    /bun-types@(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)/g,
    /"@types\/bun"\s*:\s*"((?:[\^~]|>=?)?\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)"/g,
    /@types\/bun@(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)/g,
    /bun-version\s*[:=]\s*["']?(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)/gi,
    /\bBUN_VERSION\b\s*[:=]\s*["']?(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)/g,
  ];
}

export function readCanonicalBunVersion(packageJsonText: string): string {
  let packageJson: { packageManager?: string };
  try {
    packageJson = JSON.parse(packageJsonText) as { packageManager?: string };
  } catch {
    throw new Error(
      "package.json is not valid JSON, so the Bun version cannot be read. Canonical file: package.json",
    );
  }

  const field = packageJson.packageManager;
  const match =
    typeof field === "string" ? /^bun@(\d+\.\d+\.\d+)$/.exec(field) : null;
  const version = match?.[1];
  if (version === undefined) {
    throw new Error(
      "package.json packageManager must be an exact Bun pin (bun@<major>.<minor>.<patch>). Canonical file: package.json",
    );
  }
  return version;
}

function isScannedFile(name: string): boolean {
  return (
    SCANNED_NAMES.has(name) ||
    name.startsWith("Dockerfile") ||
    SCANNED_EXTENSIONS.has(extname(name))
  );
}

function addPin(
  pins: HardcodedBunVersion[],
  seen: Set<string>,
  pin: HardcodedBunVersion,
): void {
  const key = `${pin.path}:${pin.line}:${pin.version}`;
  if (seen.has(key)) {
    return;
  }
  seen.add(key);
  pins.push(pin);
}

function pinsInFile(file: TextFile): HardcodedBunVersion[] {
  const pins: HardcodedBunVersion[] = [];
  const seen = new Set<string>();
  const base = basename(file.path);

  if (base === ".bun-version") {
    const version = file.text.trim();
    if (version.length > 0) {
      addPin(pins, seen, { path: file.path, line: 1, version });
    }
    return pins;
  }

  const lines = file.text.split(/\r?\n/);
  if (base === ".tool-versions") {
    for (let index = 0; index < lines.length; index++) {
      const match = /^bun\s+(\S+)/.exec(lines[index] ?? "");
      const version = match?.[1];
      if (version !== undefined) {
        addPin(pins, seen, { path: file.path, line: index + 1, version });
      }
    }
    return pins;
  }

  const patterns = pinPatterns();
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index] ?? "";
    for (const pattern of patterns) {
      pattern.lastIndex = 0;
      for (const match of line.matchAll(pattern)) {
        const version = match[1];
        if (version === undefined) {
          continue;
        }
        addPin(pins, seen, { path: file.path, line: index + 1, version });
      }
    }
  }
  return pins;
}

function listTextFiles(repoRoot: string): TextFile[] {
  const files: TextFile[] = [];

  function visit(directory: string): void {
    const entries = readdirSync(directory, { withFileTypes: true });
    for (const entry of entries) {
      if (SKIP_DIRECTORIES.has(entry.name)) {
        continue;
      }
      const fullPath = join(directory, entry.name);
      if (entry.isDirectory()) {
        visit(fullPath);
        continue;
      }
      if (!entry.isFile() || !isScannedFile(entry.name)) {
        continue;
      }
      files.push({
        path: relative(repoRoot, fullPath),
        text: readFileSync(fullPath, "utf8"),
      });
    }
  }

  visit(repoRoot);
  return files;
}

function formatBunVersionDrift(
  canonicalVersion: string,
  pins: HardcodedBunVersion[],
): string {
  const lines = [
    `Hardcoded Bun version does not match package.json packageManager (bun@${canonicalVersion}). Canonical file: package.json`,
    ...pins.map((pin) => `${pin.path}:${pin.line} pins ${pin.version}`),
  ];
  return lines.join("\n");
}

export function assertCanonicalBunVersion(repoRoot: string): void {
  const packageJsonText = readFileSync(join(repoRoot, "package.json"), "utf8");
  const canonicalVersion = readCanonicalBunVersion(packageJsonText);
  const pins = listTextFiles(repoRoot)
    .flatMap((file) => pinsInFile(file))
    .filter((pin) => pin.version !== canonicalVersion)
    .sort(
      (left, right) =>
        left.path.localeCompare(right.path) || left.line - right.line,
    );

  if (pins.length > 0) {
    throw new Error(formatBunVersionDrift(canonicalVersion, pins));
  }
}

if (import.meta.main) {
  try {
    assertCanonicalBunVersion(join(import.meta.dirname, ".."));
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Bun version check failed";
    console.error(message);
    process.exit(1);
  }
}
