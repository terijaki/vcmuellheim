import type { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import type { MigrationRunnerEnv } from "./env";

export type MigrationPhase = "pre-deploy" | "post-deploy";
export type MigrationRisk = "low" | "high";

export type MigrationStats = Record<string, unknown>;

export type MigrationRunResult = {
  stats: MigrationStats;
};

export type MigrationLogger = {
  info: (message: string, extra?: Record<string, unknown>) => void;
  warn: (message: string, extra?: Record<string, unknown>) => void;
  error: (message: string, extra?: Record<string, unknown>) => void;
};

export type MigrationContext = {
  docClient: DynamoDBDocumentClient;
  env: MigrationRunnerEnv;
  logger: MigrationLogger;
  /** When set, migrations may write reports (e.g. CSV/JSON) for CI artifact upload. */
  artifactsDir: string | undefined;
};

export type MigrationHandler = (
  ctx: MigrationContext,
) => Promise<MigrationRunResult>;

type MigrationBase = {
  id: string;
  phase: MigrationPhase;
  description: string;
  dryRun: MigrationHandler;
  apply: MigrationHandler;
};

export type LowRiskMigrationDefinition = MigrationBase & {
  risk: "low";
  reason?: string;
};

export type HighRiskMigrationDefinition = MigrationBase & {
  risk: "high";
  reason: string;
};

export type MigrationDefinition =
  LowRiskMigrationDefinition | HighRiskMigrationDefinition;

export type DefinedMigration = MigrationDefinition;

export function defineMigration<T extends MigrationDefinition>(
  definition: T,
): T {
  if (!definition.id.trim()) {
    throw new Error("Migration id must be a non-empty string");
  }
  if (!definition.description.trim()) {
    throw new Error(
      `Migration ${definition.id}: description must be non-empty`,
    );
  }
  if (definition.risk === "high" && !definition.reason?.trim()) {
    throw new Error(
      `Migration ${definition.id}: reason is required for high-risk migrations (explain risk and rollback)`,
    );
  }
  if (
    typeof definition.dryRun !== "function" ||
    typeof definition.apply !== "function"
  ) {
    throw new Error(
      `Migration ${definition.id}: dryRun and apply must be functions`,
    );
  }

  return definition;
}

export function isDefinedMigration(value: unknown): value is DefinedMigration {
  if (!value || typeof value !== "object") return false;
  if (!("risk" in value) || !("phase" in value) || !("id" in value)) {
    return false;
  }
  if (
    !("description" in value) ||
    !("dryRun" in value) ||
    !("apply" in value)
  ) {
    return false;
  }
  if (value.risk !== "low" && value.risk !== "high") return false;
  if (value.phase !== "pre-deploy" && value.phase !== "post-deploy") {
    return false;
  }
  if (typeof value.id !== "string" || !value.id.trim()) return false;
  if (typeof value.description !== "string" || !value.description.trim()) {
    return false;
  }
  if (typeof value.dryRun !== "function" || typeof value.apply !== "function") {
    return false;
  }
  if (value.risk === "high") {
    return (
      "reason" in value &&
      typeof value.reason === "string" &&
      value.reason.trim().length > 0
    );
  }
  return true;
}
