import { execFileSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { BUN_LAMBDA_COMPILE_TARGET, BUN_VERSION } from "@utils/buntime";

const runtimeEntryPath = path.join(__dirname, "runtime.ts");

/** Read `bun --version` from the local Bun used for CDK bundling. */
export function readLocalBunVersion(bunExecutable = "bun"): string {
  return execFileSync(bunExecutable, ["--version"], {
    encoding: "utf8",
  }).trim();
}

/**
 * Compile packaging must use the pinned Bun version (`.bun-version` /
 * `package.json` packageManager, exposed as {@link BUN_VERSION}).
 */
export function assertLocalBunMatchesPinnedVersion(
  bunVersionOutput: string,
  expectedVersion: string = BUN_VERSION,
): void {
  const actual = bunVersionOutput.trim();
  if (actual !== expectedVersion) {
    throw new Error(
      `Bun compile requires bun ${expectedVersion} (pinned for Lambda packaging), but \`bun --version\` reported ${actual}. Install the pinned Bun from .bun-version before synthesizing.`,
    );
  }
}

/** Generated compile entry that links the handler into the Runtime API loop. */
export function compiledLambdaEntrySource(
  entryPath: string,
  runtimePath: string = runtimeEntryPath,
): string {
  return [
    `import { handler } from ${JSON.stringify(entryPath)};`,
    `import { startCompiledLambdaRuntime } from ${JSON.stringify(runtimePath)};`,
    "",
    "startCompiledLambdaRuntime(handler).catch((error: unknown) => {",
    "  console.error(error);",
    "  process.exit(1);",
    "});",
    "",
  ].join("\n");
}

/**
 * Build a standalone Lambda `bootstrap` binary with the handler and Runtime API
 * loop compiled in. Ships only that executable (mode 0755).
 */
export function bundleCompiledBunLambda(options: {
  entryPath: string;
  outputDir: string;
  repoRoot: string;
}): void {
  const { entryPath, outputDir, repoRoot } = options;
  mkdirSync(outputDir, { recursive: true });

  assertLocalBunMatchesPinnedVersion(readLocalBunVersion());

  const compileScratch = mkdtempSync(
    path.join(tmpdir(), "bun-lambda-compile-"),
  );
  const compileEntryPath = path.join(compileScratch, "compile-entry.ts");
  const bootstrapPath = path.join(outputDir, "bootstrap");

  try {
    writeFileSync(
      compileEntryPath,
      compiledLambdaEntrySource(entryPath, runtimeEntryPath),
    );

    execFileSync(
      "bun",
      [
        "build",
        compileEntryPath,
        "--compile",
        "--minify",
        `--target=${BUN_LAMBDA_COMPILE_TARGET}`,
        "--outfile",
        bootstrapPath,
      ],
      { cwd: repoRoot, stdio: "inherit" },
    );

    if (!existsSync(bootstrapPath)) {
      throw new Error(
        `Bun compile did not produce ${bootstrapPath}. Check --outfile and --target=${BUN_LAMBDA_COMPILE_TARGET}.`,
      );
    }
    chmodSync(bootstrapPath, 0o755);

    // Defensive: never ship the generated TypeScript entry if Bun wrote beside the binary.
    const strayEntry = path.join(outputDir, "compile-entry.ts");
    if (existsSync(strayEntry)) {
      unlinkSync(strayEntry);
    }
  } finally {
    rmSync(compileScratch, { recursive: true, force: true });
  }
}
