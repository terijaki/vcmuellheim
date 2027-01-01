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
import { BUN_LAMBDA_COMPILE_TARGET } from "@utils/buntime";

const runtimeEntryPath = path.join(__dirname, "runtime.ts");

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

  const compileScratch = mkdtempSync(
    path.join(tmpdir(), "bun-lambda-compile-"),
  );
  const compileEntryPath = path.join(compileScratch, "compile-entry.ts");
  const bootstrapPath = path.join(outputDir, "bootstrap");

  try {
    writeFileSync(
      compileEntryPath,
      [
        `import { handler } from ${JSON.stringify(entryPath)};`,
        `import { startCompiledLambdaRuntime } from ${JSON.stringify(runtimeEntryPath)};`,
        "",
        "void startCompiledLambdaRuntime(handler);",
        "",
      ].join("\n"),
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
