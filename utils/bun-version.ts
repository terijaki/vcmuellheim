import { existsSync, readdirSync, readFileSync } from "node:fs";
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

const BUN_VERSION_RE = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;
const SETUP_BUN_USES_RE = /^\s*-\s*uses:\s*oven-sh\/setup-bun(?:@\S+)?\s*$/;
const HARDCODED_SETUP_BUN_VERSION_RE =
  /^\s*bun-version\s*:\s*["']?(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)["']?\s*$/i;
const BUN_VERSION_FILE_RE =
  /^\s*bun-version-file\s*:\s*["']?\.bun-version["']?\s*$/i;

type TextFile = {
  path: string;
  text: string;
};

type HardcodedBunVersion = {
  path: string;
  line: number;
  version: string;
};

type SetupBunStep = {
  path: string;
  usesLine: number;
  hasVersionFile: boolean;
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
    /(?<![\w-])bun-version\s*[:=]\s*["']?(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)/gi,
    /\bBUN_VERSION\b\s*[:=]\s*["']?(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)/g,
  ];
}

export function readBunVersionFile(bunVersionText: string): string {
  const version = bunVersionText.trim();
  if (!BUN_VERSION_RE.test(version)) {
    throw new Error(
      ".bun-version must contain an exact Bun pin (<major>.<minor>.<patch>). Canonical file: .bun-version",
    );
  }
  return version;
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

function listWorkflowFiles(repoRoot: string): TextFile[] {
  const workflowsDir = join(repoRoot, ".github", "workflows");
  if (!existsSync(workflowsDir)) {
    return [];
  }

  const files: TextFile[] = [];
  for (const entry of readdirSync(workflowsDir, { withFileTypes: true })) {
    if (!entry.isFile()) {
      continue;
    }
    const extension = extname(entry.name);
    if (extension !== ".yml" && extension !== ".yaml") {
      continue;
    }
    const fullPath = join(workflowsDir, entry.name);
    files.push({
      path: relative(repoRoot, fullPath),
      text: readFileSync(fullPath, "utf8"),
    });
  }
  return files;
}

function parseSetupBunSteps(file: TextFile): SetupBunStep[] {
  const lines = file.text.split(/\r?\n/);
  const steps: SetupBunStep[] = [];

  for (let index = 0; index < lines.length; index++) {
    const line = lines[index] ?? "";
    if (!SETUP_BUN_USES_RE.test(line)) {
      continue;
    }

    const usesIndent = line.match(/^\s*/)?.[0]?.length ?? 0;
    let hasVersionFile = false;

    for (let cursor = index + 1; cursor < lines.length; cursor++) {
      const next = lines[cursor] ?? "";
      if (next.trim() === "" || next.trimStart().startsWith("#")) {
        continue;
      }
      const nextIndent = next.match(/^\s*/)?.[0]?.length ?? 0;
      if (nextIndent <= usesIndent && next.trimStart().startsWith("- ")) {
        break;
      }

      if (BUN_VERSION_FILE_RE.test(next)) {
        hasVersionFile = true;
      }
    }

    steps.push({
      path: file.path,
      usesLine: index + 1,
      hasVersionFile,
    });
  }

  return steps;
}

function assertSetupBunUsesVersionFile(repoRoot: string): void {
  const problems: string[] = [];

  for (const file of listWorkflowFiles(repoRoot)) {
    for (const step of parseSetupBunSteps(file)) {
      if (!step.hasVersionFile) {
        problems.push(
          `${step.path}:${step.usesLine} oven-sh/setup-bun must set bun-version-file: .bun-version`,
        );
      }
    }

    const lines = file.text.split(/\r?\n/);
    for (let index = 0; index < lines.length; index++) {
      const line = lines[index] ?? "";
      const hardcoded = HARDCODED_SETUP_BUN_VERSION_RE.exec(line);
      if (hardcoded?.[1] === undefined) {
        continue;
      }
      problems.push(
        `${file.path}:${index + 1} hardcoded bun-version: ${hardcoded[1]} is not allowed; use bun-version-file: .bun-version`,
      );
    }
  }

  if (problems.length > 0) {
    throw new Error(
      [
        "GitHub Actions oven-sh/setup-bun steps must use bun-version-file: .bun-version (no hardcoded bun-version).",
        ...problems,
      ].join("\n"),
    );
  }
}

function environmentJsonPins(
  file: TextFile,
  canonicalVersion: string,
): HardcodedBunVersion[] {
  return pinsInFile(file).filter((pin) => pin.version !== canonicalVersion);
}

function assertEnvironmentJsonBunVersion(
  repoRoot: string,
  canonicalVersion: string,
): void {
  const environmentPath = join(repoRoot, ".cursor", "environment.json");
  if (!existsSync(environmentPath)) {
    return;
  }

  const file: TextFile = {
    path: relative(repoRoot, environmentPath),
    text: readFileSync(environmentPath, "utf8"),
  };

  let parsed: unknown;
  try {
    parsed = JSON.parse(file.text);
  } catch {
    throw new Error(
      `${file.path} is not valid JSON, so its Bun version cannot be checked`,
    );
  }

  const problems: string[] = [];
  if (parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)) {
    const record = parsed as Record<string, unknown>;
    for (const key of ["bun", "bunVersion", "bun_version"] as const) {
      const value = record[key];
      if (typeof value !== "string") {
        continue;
      }
      const match = /^(?:bun@)?(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)$/.exec(
        value.trim(),
      );
      const version = match?.[1];
      if (version !== undefined && version !== canonicalVersion) {
        problems.push(
          `${file.path} field "${key}" pins ${version} (expected ${canonicalVersion})`,
        );
      }
    }
  }

  for (const pin of environmentJsonPins(file, canonicalVersion)) {
    problems.push(`${pin.path}:${pin.line} pins ${pin.version}`);
  }

  if (problems.length > 0) {
    throw new Error(
      [
        `.cursor/environment.json Bun version must match .bun-version (${canonicalVersion})`,
        ...problems,
      ].join("\n"),
    );
  }
}

function assertBunVersionFileMatchesPackageManager(
  repoRoot: string,
  packageManagerVersion: string,
): string {
  const bunVersionPath = join(repoRoot, ".bun-version");
  if (!existsSync(bunVersionPath)) {
    throw new Error(
      ".bun-version is required and must match package.json packageManager. Canonical file: .bun-version",
    );
  }

  const bunVersion = readBunVersionFile(readFileSync(bunVersionPath, "utf8"));
  if (bunVersion !== packageManagerVersion) {
    throw new Error(
      `.bun-version (${bunVersion}) must match package.json packageManager (bun@${packageManagerVersion})`,
    );
  }
  return bunVersion;
}

export function assertCanonicalBunVersion(repoRoot: string): void {
  const packageJsonText = readFileSync(join(repoRoot, "package.json"), "utf8");
  const packageManagerVersion = readCanonicalBunVersion(packageJsonText);
  const canonicalVersion = assertBunVersionFileMatchesPackageManager(
    repoRoot,
    packageManagerVersion,
  );

  assertSetupBunUsesVersionFile(repoRoot);
  assertEnvironmentJsonBunVersion(repoRoot, canonicalVersion);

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
