import { bundleCompiledBunLambda } from "@lib/buntime/bundle-compile";
import {
  BUN_LAMBDA_TASK_ROOT_BUNFIG,
  BUN_LAMBDA_WRITABLE_ENV,
} from "@lib/buntime/lambda-env";
import { BUN_DOCKER_IMAGE, BUN_TIME_LAYER_SSM_NAME } from "@utils/buntime";
import {
  buildLambdaFunctionName,
  buildLambdaLogGroupName,
} from "@utils/lambda-names";
import * as cdk from "aws-cdk-lib";
import * as lambda from "aws-cdk-lib/aws-lambda";
import * as logs from "aws-cdk-lib/aws-logs";
import * as ssm from "aws-cdk-lib/aws-ssm";
import type { Construct } from "constructs";
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  writeFileSync,
} from "node:fs";
import { execFileSync } from "node:child_process";
import path from "node:path";

export type VcmBunFunctionBundleMode = "layer" | "compile";

export interface VcmBunFunctionProps {
  namespace: string;
  name: string;
  /** Path to the TypeScript handler entry (must export `handler`). */
  entry: string;
  /**
   * How to package the function.
   * - `layer` (default): shell bootstrap + `index.js` on the account Bun layer.
   * - `compile`: single `bootstrap` binary with handler + Runtime API loop linked in.
   */
  bundleMode?: VcmBunFunctionBundleMode;
  timeout?: cdk.Duration;
  memorySize?: number;
  environment?: Record<string, string>;
}

/**
 * Lambda on `provided.al2023` for Bun handlers.
 *
 * Default `bundleMode: "layer"` keeps the account-scoped Bun custom runtime layer
 * published by {@link BunTimeStack}. `bundleMode: "compile"` ships a standalone
 * Linux x64 binary and does not attach the layer.
 */
export class VcmBunFunction extends cdk.Resource {
  public readonly lambdaFunction: lambda.Function;

  constructor(scope: Construct, id: string, props: VcmBunFunctionProps) {
    super(scope, id);

    const {
      namespace,
      name,
      entry,
      bundleMode = "layer",
      timeout = cdk.Duration.seconds(30),
      memorySize = 512,
      environment = {},
    } = props;

    const cdkEnvironment = process.env.CDK_ENVIRONMENT || "dev";
    const logRetention =
      cdkEnvironment === "prod"
        ? logs.RetentionDays.TWO_MONTHS
        : logs.RetentionDays.ONE_WEEK;

    const logGroup = new logs.LogGroup(this, "LogGroup", {
      logGroupName: buildLambdaLogGroupName(namespace, name),
      retention: logRetention,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
    });

    const repoRoot = path.join(__dirname, "../..");
    const entryPath = path.isAbsolute(entry)
      ? entry
      : path.join(repoRoot, entry);

    const layers =
      bundleMode === "layer"
        ? [
            lambda.LayerVersion.fromLayerVersionArn(
              this,
              "BunTimeLayer",
              ssm.StringParameter.valueForStringParameter(
                this,
                BUN_TIME_LAYER_SSM_NAME,
              ),
            ),
          ]
        : undefined;

    this.lambdaFunction = new lambda.Function(this, "Function", {
      functionName: buildLambdaFunctionName(name),
      runtime: lambda.Runtime.PROVIDED_AL2023,
      architecture: lambda.Architecture.X86_64,
      handler: bundleMode === "compile" ? "bootstrap" : "index.handler",
      timeout,
      memorySize,
      logGroup,
      layers,
      environment: {
        CDK_ENVIRONMENT: process.env.CDK_ENVIRONMENT || "dev",
        ...environment,
        ...BUN_LAMBDA_WRITABLE_ENV,
      },
      code: lambda.Code.fromAsset(path.dirname(entryPath), {
        // Default SOURCE hashing only fingerprints the entry directory and
        // JSON-serialized bundling options (tryBundle is dropped). Handler
        // imports, runtime.ts, and bundleMode would not change the asset key.
        assetHashType: cdk.AssetHashType.OUTPUT,
        bundling: {
          image: cdk.DockerImage.fromRegistry(BUN_DOCKER_IMAGE),
          local: {
            tryBundle(outputDir: string) {
              try {
                if (bundleMode === "compile") {
                  bundleCompiledBunLambda({
                    entryPath,
                    outputDir,
                    repoRoot,
                  });
                  return true;
                }

                mkdirSync(outputDir, { recursive: true });
                execFileSync(
                  "bun",
                  [
                    "build",
                    entryPath,
                    "--outfile",
                    path.join(outputDir, "index.js"),
                    "--target=bun",
                    "--minify",
                  ],
                  { cwd: repoRoot, stdio: "inherit" },
                );
                const indexPath = path.join(outputDir, "index.js");
                if (!existsSync(indexPath)) {
                  throw new Error(
                    `Bun build did not produce ${indexPath}. Do not combine --outfile with --sourcemap=linked for CDK temp output dirs.`,
                  );
                }
                const bootstrapPath = path.join(outputDir, "bootstrap");
                copyFileSync(
                  path.join(__dirname, "../buntime/bootstrap"),
                  bootstrapPath,
                );
                chmodSync(bootstrapPath, 0o755);
                writeFileSync(
                  path.join(outputDir, "bunfig.toml"),
                  BUN_LAMBDA_TASK_ROOT_BUNFIG,
                );
                return true;
              } catch (error) {
                throw new Error(
                  `Bun Lambda bundling failed for ${name} (Docker fallback is disabled): ${error}`,
                  { cause: error },
                );
              }
            },
          },
        },
      }),
    });
  }
}
