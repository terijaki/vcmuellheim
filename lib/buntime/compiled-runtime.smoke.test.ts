import { afterEach, describe, expect, it } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { BUN_LAMBDA_COMPILE_TARGET } from "@utils/buntime";
import { bundleCompiledBunLambda } from "./bundle-compile";

const repoRoot = path.join(import.meta.dirname, "../..");

describe("compiled Bun Lambda bootstrap", () => {
  const scratchDirs: string[] = [];

  afterEach(() => {
    for (const dir of scratchDirs.splice(0)) {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("starts against a stub Runtime API and posts an invocation response", async () => {
    const workDir = mkdtempSync(path.join(tmpdir(), "bun-compile-smoke-"));
    scratchDirs.push(workDir);

    const handlerPath = path.join(workDir, "handler.ts");
    writeFileSync(
      handlerPath,
      [
        "export const handler = async (event: { ping?: string }) => ({",
        '  pong: event.ping ?? "missing",',
        "});",
        "",
      ].join("\n"),
    );

    const outputDir = path.join(workDir, "asset");
    bundleCompiledBunLambda({
      entryPath: handlerPath,
      outputDir,
      repoRoot,
    });

    const bootstrapPath = path.join(outputDir, "bootstrap");
    const bootstrapStat = await Bun.file(bootstrapPath).stat();
    expect(bootstrapStat.mode & 0o111).not.toBe(0);

    let responseBody: string | undefined;
    let nextCalls = 0;

    const server = Bun.serve({
      port: 0,
      async fetch(request) {
        const url = new URL(request.url);
        if (url.pathname === "/2018-06-01/runtime/invocation/next") {
          nextCalls += 1;
          if (nextCalls > 1) {
            // Production loops forever; park the second next until the process is killed.
            await Bun.sleep(60_000);
            return new Response("stale", { status: 500 });
          }
          return new Response(JSON.stringify({ ping: "compile" }), {
            headers: {
              "Content-Type": "application/json",
              "Lambda-Runtime-Aws-Request-Id": "smoke-req-1",
              "Lambda-Runtime-Deadline-Ms": String(Date.now() + 10_000),
              "Lambda-Runtime-Invoked-Function-Arn":
                "arn:aws:lambda:eu-central-1:123:function:smoke",
            },
          });
        }

        if (
          url.pathname === "/2018-06-01/runtime/invocation/smoke-req-1/response"
        ) {
          responseBody = await request.text();
          return new Response(null, { status: 202 });
        }

        if (
          url.pathname === "/2018-06-01/runtime/invocation/smoke-req-1/error"
        ) {
          responseBody = `error:${await request.text()}`;
          return new Response(null, { status: 202 });
        }

        return new Response(`unexpected ${url.pathname}`, { status: 404 });
      },
    });

    const proc = Bun.spawn([bootstrapPath], {
      cwd: outputDir,
      env: {
        ...process.env,
        AWS_LAMBDA_RUNTIME_API: `127.0.0.1:${server.port}`,
        AWS_LAMBDA_FUNCTION_NAME: "vcm-bun-compile-smoke",
        AWS_LAMBDA_FUNCTION_MEMORY_SIZE: "512",
        AWS_LAMBDA_FUNCTION_VERSION: "$LATEST",
        AWS_LAMBDA_LOG_GROUP_NAME: "/vcm/test/smoke",
        AWS_LAMBDA_LOG_STREAM_NAME: "smoke",
        LAMBDA_TASK_ROOT: outputDir,
        _HANDLER: "bootstrap",
        HOME: "/tmp",
        TMPDIR: "/tmp",
      },
      stdout: "pipe",
      stderr: "pipe",
    });

    const deadline = Date.now() + 15_000;
    while (responseBody === undefined && Date.now() < deadline) {
      await Bun.sleep(25);
    }

    proc.kill();
    await proc.exited;
    server.stop(true);

    expect(responseBody).toBe(JSON.stringify({ pong: "compile" }));
    expect(BUN_LAMBDA_COMPILE_TARGET).toBe("bun-linux-x64");
  }, 60_000);
});
