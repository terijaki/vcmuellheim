import { bundleCompiledBunLambda } from "@lib/buntime/bundle-compile";
import { BUN_LAMBDA_WRITABLE_ENV } from "@lib/buntime/lambda-env";
import { BUN_DOCKER_IMAGE } from "@utils/buntime";
import {
  buildLambdaFunctionName,
  buildLambdaLogGroupName,
} from "@utils/lambda-names";
import * as cdk from "aws-cdk-lib";
import * as lambda from "aws-cdk-lib/aws-lambda";
import * as logs from "aws-cdk-lib/aws-logs";
import type { Construct } from "constructs";
import path from "node:path";

export interface VcmBunFunctionProps {
  namespace: string;
  name: string;
  /** Path to the TypeScript handler entry (must export `handler`). */
  entry: string;
  timeout?: cdk.Duration;
  memorySize?: number;
  environment?: Record<string, string>;
}

/**
 * Lambda on `provided.al2023` for Bun handlers.
 *
 * Packages a standalone Linux x64 `bootstrap` binary via `bun build --compile`
 * (handler + Runtime API loop linked in). No custom runtime layer.
 */
export class VcmBunFunction extends cdk.Resource {
  public readonly lambdaFunction: lambda.Function;

  constructor(scope: Construct, id: string, props: VcmBunFunctionProps) {
    super(scope, id);

    const {
      namespace,
      name,
      entry,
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

    this.lambdaFunction = new lambda.Function(this, "Function", {
      functionName: buildLambdaFunctionName(name),
      runtime: lambda.Runtime.PROVIDED_AL2023,
      architecture: lambda.Architecture.X86_64,
      handler: "bootstrap",
      timeout,
      memorySize,
      logGroup,
      environment: {
        CDK_ENVIRONMENT: process.env.CDK_ENVIRONMENT || "dev",
        ...environment,
        ...BUN_LAMBDA_WRITABLE_ENV,
      },
      code: lambda.Code.fromAsset(path.dirname(entryPath), {
        // Default SOURCE hashing only fingerprints the entry directory and
        // JSON-serialized bundling options (tryBundle is dropped). Handler
        // imports and runtime.ts would not change the asset key.
        assetHashType: cdk.AssetHashType.OUTPUT,
        bundling: {
          image: cdk.DockerImage.fromRegistry(BUN_DOCKER_IMAGE),
          local: {
            tryBundle(outputDir: string) {
              try {
                bundleCompiledBunLambda({
                  entryPath,
                  outputDir,
                  repoRoot,
                });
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
