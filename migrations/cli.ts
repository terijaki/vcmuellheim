#!/usr/bin/env bun

/**
 * DynamoDB migration runner CLI.
 *
 * Deploy workflows (low-risk auto-apply for a phase):
 *   bun migrations/cli.ts --phase pre-deploy --mode apply --risk low
 *   bun migrations/cli.ts --phase post-deploy --mode apply --risk low
 *
 * Manual high-risk / targeted runs:
 *   bun migrations/cli.ts --mode dry-run --id <YYYY-MM-DD-slug>
 *   bun migrations/cli.ts --mode apply --id <YYYY-MM-DD-slug> [--environment prod|dev]
 */

import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { dynamoDBClient } from "@/lib/db/client";
import { loadAllMigrations } from "./discover";
import {
  createMigrationRunnerEnv,
  resolveCdkEnvironment,
  type CdkEnvironment,
} from "./env";
import {
  ensureMigrationArtifactsDir,
  resolveArtifactsDir,
  runDeployPhase,
  runSingleMigration,
} from "./runner";
import {
  appendGithubStepSummary,
  buildMigrationSummaryMarkdown,
  writeMigrationRunArtifact,
} from "./summary";
import type { MigrationPhase, MigrationRisk } from "./define-migration";

function printUsage(): void {
  console.error(`Usage:
  bun migrations/cli.ts --phase <pre-deploy|post-deploy> --mode apply --risk low
  bun migrations/cli.ts --mode <dry-run|apply> --id <YYYY-MM-DD-slug> [--environment prod|dev]`);
}

function parseArgs(argv: string[]): Map<string, string> {
  const args = new Map<string, string>();
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (!token?.startsWith("--")) continue;
    const key = token.slice(2);
    const value = argv[index + 1];
    if (!value || value.startsWith("--")) {
      console.error(`Missing value for --${key}`);
      process.exit(1);
    }
    args.set(key, value);
    index += 1;
  }
  return args;
}

function parsePhase(value: string | undefined): MigrationPhase | undefined {
  if (value === "pre-deploy" || value === "post-deploy") return value;
  return undefined;
}

function parseMode(value: string | undefined): "dry-run" | "apply" | undefined {
  if (value === "dry-run" || value === "apply") return value;
  return undefined;
}

function parseRisk(value: string | undefined): MigrationRisk | undefined {
  if (value === "low" || value === "high") return value;
  return undefined;
}

function parseEnvironment(
  value: string | undefined,
): CdkEnvironment | undefined {
  if (value === undefined) return undefined;
  if (value === "prod" || value === "dev") return value;
  console.error("environment must be prod or dev");
  process.exit(1);
}

async function main(): Promise<void> {
  // Match CDK default region when callers have not configured AWS yet.
  process.env.AWS_REGION ??= process.env.CDK_REGION ?? "eu-central-1";
  process.env.AWS_DEFAULT_REGION ??= process.env.AWS_REGION;

  const args = parseArgs(process.argv.slice(2));
  const phase = parsePhase(args.get("phase"));
  const mode = parseMode(args.get("mode"));
  const risk = parseRisk(args.get("risk"));
  const migrationId = args.get("id");
  const environmentOverride = parseEnvironment(args.get("environment"));

  if (environmentOverride) {
    process.env.CDK_ENVIRONMENT = environmentOverride;
  }

  const artifactsDir = resolveArtifactsDir();
  await ensureMigrationArtifactsDir(artifactsDir);

  // Phase deploy path: auto-run low-risk migrations for pre/post-deploy.
  if (phase) {
    if (mode !== "apply") {
      console.error("Deploy phase runs require --mode apply");
      printUsage();
      process.exit(1);
    }
    if (risk !== "low") {
      console.error(
        "Deploy phase auto-runs require --risk low (high-risk migrations use --id with workflow_dispatch)",
      );
      printUsage();
      process.exit(1);
    }
    if (migrationId) {
      console.error("Do not combine --phase with --id; use one or the other");
      printUsage();
      process.exit(1);
    }

    const env = createMigrationRunnerEnv({
      environment: resolveCdkEnvironment(process.env.CDK_ENVIRONMENT),
    });
    const result = await runDeployPhase({
      phase,
      env,
      autoApplyOnlyLowRisk: true,
      riskFilter: "low",
      artifactsDir,
      gitSha: process.env.GITHUB_SHA,
    });
    process.exit(result.exitCode);
  }

  // Targeted single migration (dry-run or apply), typically high-risk manual runs.
  if (migrationId && mode) {
    const env = createMigrationRunnerEnv({
      environment: resolveCdkEnvironment(process.env.CDK_ENVIRONMENT),
    });
    const migrations = await loadAllMigrations();
    const match = migrations.find(
      (entry) => entry.migration.id === migrationId,
    );
    if (!match) {
      console.error(`Unknown migration id: ${migrationId}`);
      process.exit(1);
    }

    if (risk && match.migration.risk !== risk) {
      console.error(
        `Migration ${migrationId} has risk "${match.migration.risk}", not "${risk}"`,
      );
      process.exit(1);
    }

    const docClient = DynamoDBDocumentClient.from(dynamoDBClient, {
      marshallOptions: { removeUndefinedValues: true },
    });

    const result = await runSingleMigration({
      migration: match.migration,
      mode,
      env,
      docClient,
      dynamoClient: dynamoDBClient,
      migrationsTableName: env.migrationsTableName,
      artifactsDir,
      gitSha: process.env.GITHUB_SHA,
    });

    const title = `DynamoDB migration ${migrationId} (${mode})`;
    const markdown = buildMigrationSummaryMarkdown({
      title,
      environmentSlug: env.slug,
      phase: match.migration.phase,
      rows: [result.row],
    });
    appendGithubStepSummary(markdown);
    writeMigrationRunArtifact(
      artifactsDir,
      {
        title,
        environmentSlug: env.slug,
        phase: match.migration.phase,
        generatedAt: new Date().toISOString(),
        exitCode: result.exitCode,
        rows: [result.row],
      },
      `${migrationId}-${mode}-${env.slug}`,
    );
    process.exit(result.exitCode);
  }

  printUsage();
  process.exit(1);
}

await main();
