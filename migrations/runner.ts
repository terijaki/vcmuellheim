import type { DynamoDBClient as DynamoDBClientType } from "@aws-sdk/client-dynamodb";
import type { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { mkdir } from "node:fs/promises";
import {
  dynamoDBClient as defaultDynamoClient,
  docClient as defaultDocClient,
} from "@/lib/db/client";
import { DEFAULT_MIGRATION_ARTIFACTS_DIR } from "./constants";
import { loadAllMigrations } from "./discover";
import type {
  DefinedMigration,
  MigrationContext,
  MigrationPhase,
  MigrationRisk,
} from "./define-migration";
import type { MigrationRunnerEnv } from "./env";
import {
  acquireMigrationLock,
  markMigrationDone,
  markMigrationFailed,
  MigrationLedgerConflictError,
} from "./ledger";
import {
  appendGithubStepSummary,
  buildMigrationSummaryMarkdown,
  formatStatsSummary,
  writeMigrationRunArtifact,
  type MigrationResultRow,
} from "./summary";
import {
  anyDomainTableExists,
  dynamoTableExists,
  evaluatePreDeployLedgerReadiness,
} from "./table-readiness";

export type MigrationRunnerLogger = MigrationContext["logger"];

const defaultLogger: MigrationRunnerLogger = {
  info: (message, extra) =>
    console.log(extra ? `${message} ${JSON.stringify(extra)}` : message),
  warn: (message, extra) =>
    console.warn(extra ? `${message} ${JSON.stringify(extra)}` : message),
  error: (message, extra) =>
    console.error(extra ? `${message} ${JSON.stringify(extra)}` : message),
};

export type RunSingleMigrationOptions = {
  migration: DefinedMigration;
  mode: "dry-run" | "apply";
  env: MigrationRunnerEnv;
  docClient: DynamoDBDocumentClient;
  dynamoClient: DynamoDBClientType;
  migrationsTableName: string;
  logger?: MigrationRunnerLogger;
  artifactsDir?: string;
  gitSha?: string;
};

export type RunSingleMigrationResult = {
  row: MigrationResultRow;
  exitCode: number;
};

function createMigrationContext(
  options: Omit<RunSingleMigrationOptions, "migration" | "mode">,
): MigrationContext {
  const logger = options.logger ?? defaultLogger;
  return {
    docClient: options.docClient,
    env: options.env,
    logger,
    artifactsDir: options.artifactsDir,
  };
}

export async function ensureMigrationArtifactsDir(
  artifactsDir: string | undefined,
): Promise<void> {
  if (!artifactsDir) return;
  await mkdir(artifactsDir, { recursive: true });
}

export function resolveArtifactsDir(explicit?: string): string | undefined {
  return (
    explicit ??
    process.env.MIGRATION_ARTIFACTS_DIR ??
    DEFAULT_MIGRATION_ARTIFACTS_DIR
  );
}

export async function runSingleMigration(
  options: RunSingleMigrationOptions,
): Promise<RunSingleMigrationResult> {
  const logger = options.logger ?? defaultLogger;
  const { migration } = options;
  await ensureMigrationArtifactsDir(options.artifactsDir);
  const handler =
    options.mode === "dry-run" ? migration.dryRun : migration.apply;

  if (options.mode === "dry-run") {
    const result = await handler(createMigrationContext(options));
    return {
      exitCode: 0,
      row: {
        migrationId: migration.id,
        phase: migration.phase,
        risk: migration.risk,
        mode: "dry-run",
        status: "ok",
        statsSummary: formatStatsSummary(result.stats),
      },
    };
  }

  const startedAt = new Date().toISOString();
  const lock = await acquireMigrationLock(
    options.docClient,
    options.migrationsTableName,
    {
      migrationId: migration.id,
      phase: migration.phase,
      risk: migration.risk,
      gitSha: options.gitSha,
      startedAt,
    },
  );

  if (lock.outcome === "already-done") {
    logger.info(`Migration ${migration.id} already applied — skipping`);
    return {
      exitCode: 0,
      row: {
        migrationId: migration.id,
        phase: migration.phase,
        risk: migration.risk,
        mode: "apply",
        status: "already-done",
        statsSummary: "—",
      },
    };
  }

  if (lock.outcome === "blocked-running") {
    const message = `Migration ${migration.id} is already running (ledger lock). Refuse to run twice.`;
    logger.error(message);
    return {
      exitCode: 1,
      row: {
        migrationId: migration.id,
        phase: migration.phase,
        risk: migration.risk,
        mode: "apply",
        status: "blocked-running",
        statsSummary: "—",
      },
    };
  }

  let result;
  try {
    result = await migration.apply(createMigrationContext(options));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    try {
      await markMigrationFailed(
        options.docClient,
        options.migrationsTableName,
        migration.id,
        {
          failedAt: new Date().toISOString(),
          error: message,
        },
      );
    } catch (markError) {
      logger.warn(`Could not mark migration ${migration.id} as failed`, {
        markError:
          markError instanceof Error ? markError.message : String(markError),
      });
    }
    logger.error(`Migration ${migration.id} failed`, { error: message });
    return {
      exitCode: 1,
      row: {
        migrationId: migration.id,
        phase: migration.phase,
        risk: migration.risk,
        mode: "apply",
        status: "failed",
        statsSummary: message,
      },
    };
  }

  const appliedAt = new Date().toISOString();
  try {
    await markMigrationDone(
      options.docClient,
      options.migrationsTableName,
      migration.id,
      {
        appliedAt,
        stats: result.stats,
      },
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const ledgerError = `Migration ${migration.id} applied, but ledger finalization failed; leaving lock in running state: ${message}`;
    logger.error(ledgerError, { error: message });
    return {
      exitCode: 1,
      row: {
        migrationId: migration.id,
        phase: migration.phase,
        risk: migration.risk,
        mode: "apply",
        status: "ledger-finalization-failed",
        statsSummary: ledgerError,
      },
    };
  }

  return {
    exitCode: 0,
    row: {
      migrationId: migration.id,
      phase: migration.phase,
      risk: migration.risk,
      mode: "apply",
      status: "done",
      statsSummary: formatStatsSummary(result.stats),
    },
  };
}

export type RunDeployPhaseOptions = {
  phase: MigrationPhase;
  env: MigrationRunnerEnv;
  /** When true, high-risk migrations are skipped (deploy workflow). */
  autoApplyOnlyLowRisk: boolean;
  riskFilter?: MigrationRisk;
  dynamoClient?: DynamoDBClientType;
  docClient?: DynamoDBDocumentClient;
  logger?: MigrationRunnerLogger;
  artifactsDir?: string;
  gitSha?: string;
  loadMigrations?: typeof loadAllMigrations;
  checkTableExists?: typeof dynamoTableExists;
  checkDomainTablesExist?: typeof anyDomainTableExists;
};

export type RunDeployPhaseResult = {
  exitCode: number;
  rows: MigrationResultRow[];
  markdown: string;
};

export async function runDeployPhase(
  options: RunDeployPhaseOptions,
): Promise<RunDeployPhaseResult> {
  const logger = options.logger ?? defaultLogger;
  const dynamoClient = options.dynamoClient ?? defaultDynamoClient;
  const docClient = options.docClient ?? defaultDocClient;
  const loadMigrations = options.loadMigrations ?? loadAllMigrations;
  const checkTableExists = options.checkTableExists ?? dynamoTableExists;
  const checkDomainTablesExist =
    options.checkDomainTablesExist ?? anyDomainTableExists;

  const artifactsDir = resolveArtifactsDir(options.artifactsDir);
  await ensureMigrationArtifactsDir(artifactsDir);

  const migrationsTableName = options.env.migrationsTableName;
  const migrationsTableExists = await checkTableExists(
    dynamoClient,
    migrationsTableName,
  );
  const domainTablesExist = await checkDomainTablesExist(
    dynamoClient,
    options.env,
  );

  const allMigrations = await loadMigrations();
  const phaseMigrations = allMigrations
    .map((entry) => entry.migration)
    .filter((migration) => migration.phase === options.phase)
    .filter((migration) =>
      options.riskFilter ? migration.risk === options.riskFilter : true,
    );

  if (options.phase === "pre-deploy") {
    const readiness = evaluatePreDeployLedgerReadiness({
      migrationsTableExists,
      domainTablesExist,
      preDeployMigrationCount: phaseMigrations.length,
      ephemeralPrBranchStack: options.env.isEphemeralBranchStack,
    });
    if (readiness.action === "no-op") {
      const title = "DynamoDB migrations (pre-deploy)";
      const markdown = buildMigrationSummaryMarkdown({
        title,
        environmentSlug: options.env.slug,
        phase: options.phase,
        rows: [],
        notes: [readiness.reason],
      });
      logger.info(readiness.reason);
      appendGithubStepSummary(markdown);
      writeMigrationRunArtifact(
        artifactsDir,
        {
          title,
          environmentSlug: options.env.slug,
          phase: options.phase,
          generatedAt: new Date().toISOString(),
          exitCode: 0,
          rows: [],
          notes: [readiness.reason],
        },
        `pre-deploy-${options.env.slug}`,
      );
      return { exitCode: 0, rows: [], markdown };
    }
    if (readiness.action === "fail") {
      logger.error(readiness.reason);
      const title = "DynamoDB migrations (pre-deploy)";
      const markdown = buildMigrationSummaryMarkdown({
        title,
        environmentSlug: options.env.slug,
        phase: options.phase,
        rows: [],
        notes: [readiness.reason],
      });
      appendGithubStepSummary(markdown);
      writeMigrationRunArtifact(
        artifactsDir,
        {
          title,
          environmentSlug: options.env.slug,
          phase: options.phase,
          generatedAt: new Date().toISOString(),
          exitCode: 1,
          rows: [],
          notes: [readiness.reason],
        },
        `pre-deploy-${options.env.slug}`,
      );
      return { exitCode: 1, rows: [], markdown };
    }
  }

  if (!migrationsTableExists) {
    const reason = `Migrations ledger table ${migrationsTableName} does not exist`;
    logger.error(reason);
    const title = `DynamoDB migrations (${options.phase})`;
    const markdown = buildMigrationSummaryMarkdown({
      title,
      environmentSlug: options.env.slug,
      phase: options.phase,
      rows: [],
      notes: [reason],
    });
    appendGithubStepSummary(markdown);
    writeMigrationRunArtifact(
      artifactsDir,
      {
        title,
        environmentSlug: options.env.slug,
        phase: options.phase,
        generatedAt: new Date().toISOString(),
        exitCode: 1,
        rows: [],
        notes: [reason],
      },
      `${options.phase}-${options.env.slug}`,
    );
    return { exitCode: 1, rows: [], markdown };
  }

  const rows: MigrationResultRow[] = [];
  const notes: string[] = [];
  let exitCode = 0;

  for (const migration of phaseMigrations) {
    if (options.autoApplyOnlyLowRisk && migration.risk === "high") {
      notes.push(
        `Skipped high-risk migration \`${migration.id}\` (manual workflow_dispatch dry-run → owner approval → apply)`,
      );
      rows.push({
        migrationId: migration.id,
        phase: migration.phase,
        risk: migration.risk,
        mode: "skipped",
        status: "manual-required",
        statsSummary: "—",
      });
      continue;
    }

    const result = await runSingleMigration({
      migration,
      mode: "apply",
      env: options.env,
      docClient,
      dynamoClient,
      migrationsTableName,
      logger,
      artifactsDir,
      gitSha: options.gitSha ?? process.env.GITHUB_SHA,
    });
    rows.push(result.row);
    if (result.exitCode !== 0) {
      exitCode = result.exitCode;
      notes.push(
        `Stopped ${options.phase} phase after migration \`${migration.id}\` failed; later migrations in this phase were not run.`,
      );
      break;
    }
  }

  const title = `DynamoDB migrations (${options.phase})`;
  const markdown = buildMigrationSummaryMarkdown({
    title,
    environmentSlug: options.env.slug,
    phase: options.phase,
    rows,
    notes: notes.length > 0 ? notes : undefined,
  });
  appendGithubStepSummary(markdown);
  writeMigrationRunArtifact(
    artifactsDir,
    {
      title,
      environmentSlug: options.env.slug,
      phase: options.phase,
      generatedAt: new Date().toISOString(),
      exitCode,
      rows,
      notes: notes.length > 0 ? notes : undefined,
    },
    `${options.phase}-${options.env.slug}`,
  );
  return { exitCode, rows, markdown };
}

export { MigrationLedgerConflictError };
