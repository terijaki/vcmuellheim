import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { beforeEach, describe, expect, it, mock } from "bun:test";
import { ConditionalCheckFailedException } from "@aws-sdk/client-dynamodb";
import { GetCommand, PutCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { defineMigration, isDefinedMigration } from "./define-migration";
import {
  listMigrationModuleFilenames,
  loadMigrationFromFilename,
} from "./discover";
import { MIGRATION_FILENAME_PATTERN, MIGRATION_ID_PATTERN } from "./constants";
import type { MigrationRunnerEnv } from "./env";
import {
  acquireMigrationLock,
  getLedgerItem,
  markMigrationDone,
  markMigrationFailed,
} from "./ledger";
import { evaluatePreDeployLedgerReadiness } from "./table-readiness";
import {
  appendGithubStepSummary,
  buildMigrationSummaryMarkdown,
  formatStatsSummary,
} from "./summary";
import { runDeployPhase, runSingleMigration } from "./runner";

function testEnv(
  overrides: Partial<MigrationRunnerEnv> = {},
): MigrationRunnerEnv {
  return {
    environment: "dev",
    branch: "test",
    isProd: false,
    isEphemeralBranchStack: true,
    slug: "dev-test",
    contentTableName: "vcm-content-dev-test",
    socialTableName: "vcm-social-dev-test",
    samsTableName: "sams-data-dev-test",
    migrationsTableName: "vcm-migrations-dev-test",
    ...overrides,
  };
}

describe("defineMigration", () => {
  it("requires reason for high-risk migrations", () => {
    expect(() =>
      defineMigration({
        id: "2026-01-01-sample",
        phase: "post-deploy",
        risk: "high",
        description: "Test",
        reason: "   ",
        dryRun: async () => ({ stats: {} }),
        apply: async () => ({ stats: {} }),
      }),
    ).toThrow(/reason is required/);
  });

  it("accepts low-risk migrations without reason", () => {
    const migration = defineMigration({
      id: "2026-01-01-expand",
      phase: "pre-deploy",
      risk: "low",
      description: "Expand",
      dryRun: async () => ({ stats: { scanned: 0 } }),
      apply: async () => ({ stats: { updated: 0 } }),
    });
    expect(isDefinedMigration(migration)).toBe(true);
  });
});

describe("migration contract (repository)", () => {
  it("has no duplicate migration ids and valid modules when present", async () => {
    const filenames = await listMigrationModuleFilenames();
    const ids = new Set<string>();

    for (const filename of filenames) {
      expect(filename).toMatch(MIGRATION_FILENAME_PATTERN);
      const idFromFilename = filename.replace(/\.ts$/, "");
      expect(idFromFilename).toMatch(MIGRATION_ID_PATTERN);
      expect(ids.has(idFromFilename)).toBe(false);
      ids.add(idFromFilename);

      const { migration } = await loadMigrationFromFilename(filename);
      expect(isDefinedMigration(migration)).toBe(true);
      expect(migration.id).toBe(idFromFilename);
      if (migration.risk === "high") {
        expect(migration.reason.trim().length).toBeGreaterThan(0);
      }
    }
  });
});

describe("ledger locking", () => {
  const tableName = "test-migrations";
  let store: Record<string, Record<string, unknown>>;

  function createMockDocClient() {
    return {
      send: mock(async (command: GetCommand | PutCommand | UpdateCommand) => {
        if (command instanceof GetCommand) {
          const key = command.input.Key?.migrationId as string;
          const item = store[key];
          return { Item: item };
        }
        if (command instanceof PutCommand) {
          const item = command.input.Item as Record<string, unknown>;
          const migrationId = item.migrationId as string;
          const existing = store[migrationId];
          const status = existing?.status as string | undefined;
          const expression = command.input.ConditionExpression ?? "";
          if (expression.includes("attribute_not_exists")) {
            if (existing && status !== "failed") {
              throw new ConditionalCheckFailedException({
                message: "conditional",
                $metadata: {},
              });
            }
          }
          store[migrationId] = { ...item };
          return {};
        }
        if (command instanceof UpdateCommand) {
          const migrationId = command.input.Key?.migrationId as string;
          const existing = store[migrationId];
          if (!existing) {
            throw new Error("missing");
          }
          const values = command.input.ExpressionAttributeValues ?? {};
          if (values[":done"]) {
            const {
              error: _removedError,
              failedAt: _removedFailedAt,
              ...rest
            } = existing;
            store[migrationId] = {
              ...rest,
              status: "done",
              appliedAt: values[":appliedAt"],
              stats: values[":stats"],
            };
          }
          if (values[":failed"]) {
            store[migrationId] = {
              ...existing,
              status: "failed",
              failedAt: values[":failedAt"],
              error: values[":error"],
            };
          }
          return {};
        }
        throw new Error("unexpected command");
      }),
    };
  }

  beforeEach(() => {
    store = {};
  });

  it("skips when migration is already done", async () => {
    store["2026-01-01-a"] = { migrationId: "2026-01-01-a", status: "done" };
    const docClient = createMockDocClient();
    const lock = await acquireMigrationLock(docClient as never, tableName, {
      migrationId: "2026-01-01-a",
      phase: "post-deploy",
      risk: "low",
      startedAt: new Date().toISOString(),
    });
    expect(lock).toEqual({ outcome: "already-done" });
  });

  it("blocks when migration is running", async () => {
    store["2026-01-01-a"] = {
      migrationId: "2026-01-01-a",
      status: "running",
    };
    const docClient = createMockDocClient();
    const lock = await acquireMigrationLock(docClient as never, tableName, {
      migrationId: "2026-01-01-a",
      phase: "post-deploy",
      risk: "low",
      startedAt: new Date().toISOString(),
    });
    expect(lock).toEqual({ outcome: "blocked-running" });
  });

  it("retries after failed status", async () => {
    store["2026-01-01-a"] = {
      migrationId: "2026-01-01-a",
      status: "failed",
    };
    const docClient = createMockDocClient();
    const lock = await acquireMigrationLock(docClient as never, tableName, {
      migrationId: "2026-01-01-a",
      phase: "post-deploy",
      risk: "low",
      startedAt: new Date().toISOString(),
    });
    expect(lock).toEqual({ outcome: "acquired" });
    expect(
      (await getLedgerItem(docClient as never, tableName, "2026-01-01-a"))
        ?.status,
    ).toBe("running");
  });

  it("marks done and failed", async () => {
    store["2026-01-01-a"] = {
      migrationId: "2026-01-01-a",
      status: "running",
    };
    const docClient = createMockDocClient();
    await markMigrationDone(docClient as never, tableName, "2026-01-01-a", {
      appliedAt: "t1",
      stats: { updated: 1 },
    });
    expect(store["2026-01-01-a"]?.status).toBe("done");

    store["2026-01-01-b"] = {
      migrationId: "2026-01-01-b",
      status: "running",
    };
    await markMigrationFailed(docClient as never, tableName, "2026-01-01-b", {
      failedAt: "t2",
      error: "boom",
    });
    expect(store["2026-01-01-b"]?.status).toBe("failed");
  });

  it("markMigrationDone clears a prior error field when retrying after failure", async () => {
    store["2026-01-01-retry"] = {
      migrationId: "2026-01-01-retry",
      status: "running",
      error: "previous attempt",
      failedAt: "t0",
    };
    const docClient = createMockDocClient();
    await markMigrationDone(docClient as never, tableName, "2026-01-01-retry", {
      appliedAt: "t1",
      stats: { updated: 2 },
    });
    expect(store["2026-01-01-retry"]).toEqual({
      migrationId: "2026-01-01-retry",
      status: "done",
      appliedAt: "t1",
      stats: { updated: 2 },
    });
  });
});

describe("pre-deploy readiness", () => {
  it("no-ops on fresh stack without ledger", () => {
    expect(
      evaluatePreDeployLedgerReadiness({
        migrationsTableExists: false,
        domainTablesExist: false,
        preDeployMigrationCount: 0,
      }).action,
    ).toBe("no-op");
  });

  it("fails on production/shared-dev when domain tables exist but ledger is missing with migrations registered", () => {
    expect(
      evaluatePreDeployLedgerReadiness({
        migrationsTableExists: false,
        domainTablesExist: true,
        preDeployMigrationCount: 1,
        ephemeralPrBranchStack: false,
      }),
    ).toEqual({
      action: "fail",
      reason: expect.stringContaining("ledger table is missing"),
    });
  });

  it("no-ops on ephemeral PR branch stacks when domain tables exist but ledger is missing", () => {
    expect(
      evaluatePreDeployLedgerReadiness({
        migrationsTableExists: false,
        domainTablesExist: true,
        preDeployMigrationCount: 1,
        ephemeralPrBranchStack: true,
      }),
    ).toEqual({
      action: "no-op",
      reason:
        "Ephemeral branch stack does not have the migrations ledger table yet; skipping pre-deploy until CDK creates it",
    });
  });
});

describe("summary markdown", () => {
  it("appends consecutive GitHub step summaries without overwriting", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "migration-gh-summary-"));
    const summaryPath = path.join(dir, "step-summary.md");
    const previous = process.env.GITHUB_STEP_SUMMARY;
    process.env.GITHUB_STEP_SUMMARY = summaryPath;
    try {
      appendGithubStepSummary("## pre-deploy\n\npre body\n");
      appendGithubStepSummary("## post-deploy\n\npost body\n");
      const content = readFileSync(summaryPath, "utf8");
      expect(content).toContain("## pre-deploy");
      expect(content).toContain("## post-deploy");
      expect(content.indexOf("pre-deploy")).toBeLessThan(
        content.indexOf("post-deploy"),
      );
    } finally {
      if (previous === undefined) {
        Reflect.deleteProperty(process.env, "GITHUB_STEP_SUMMARY");
      } else {
        process.env.GITHUB_STEP_SUMMARY = previous;
      }
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("renders a stats table", () => {
    const md = buildMigrationSummaryMarkdown({
      title: "Test",
      environmentSlug: "prod",
      phase: "post-deploy",
      rows: [
        {
          migrationId: "2026-01-01-a",
          phase: "post-deploy",
          risk: "low",
          mode: "apply",
          status: "done",
          statsSummary: formatStatsSummary({ updated: 3 }),
        },
      ],
    });
    expect(md).toContain("updated=3");
    expect(md).toContain("2026-01-01-a");
  });
});

describe("runSingleMigration", () => {
  it("creates artifactsDir before dryRun runs", async () => {
    const artifactsDir = mkdtempSync(
      path.join(tmpdir(), "migration-artifacts-"),
    );
    const dryRun = mock(async (ctx: { artifactsDir: string | undefined }) => {
      expect(ctx.artifactsDir).toBe(artifactsDir);
      expect(existsSync(artifactsDir)).toBe(true);
      return { stats: {} };
    });
    const migration = defineMigration({
      id: "2026-01-01-artifacts",
      phase: "post-deploy",
      risk: "low",
      description: "artifacts test",
      dryRun,
      apply: async () => ({ stats: {} }),
    });
    try {
      await runSingleMigration({
        migration,
        mode: "dry-run",
        env: testEnv(),
        docClient: {} as never,
        dynamoClient: {} as never,
        migrationsTableName: "ledger",
        artifactsDir,
      });
      expect(dryRun).toHaveBeenCalled();
    } finally {
      rmSync(artifactsDir, { recursive: true, force: true });
    }
  });

  it("refuses concurrent apply when ledger shows running", async () => {
    const migration = defineMigration({
      id: "2026-01-01-concurrent",
      phase: "post-deploy",
      risk: "low",
      description: "noop",
      dryRun: async () => ({ stats: {} }),
      apply: async () => ({ stats: { updated: 1 } }),
    });

    const store: Record<string, Record<string, unknown>> = {
      "2026-01-01-concurrent": {
        migrationId: "2026-01-01-concurrent",
        status: "running",
      },
    };

    const docClient = {
      send: mock(async (command: GetCommand | PutCommand | UpdateCommand) => {
        if (command instanceof GetCommand) {
          const key = command.input.Key?.migrationId as string;
          return { Item: store[key] };
        }
        throw new Error("unexpected");
      }),
    };

    const result = await runSingleMigration({
      migration,
      mode: "apply",
      env: testEnv(),
      docClient: docClient as never,
      dynamoClient: {} as never,
      migrationsTableName: "ledger",
    });

    expect(result.exitCode).toBe(1);
    expect(result.row.status).toBe("blocked-running");
  });

  it("does not mark failed when apply succeeds but markMigrationDone rejects", async () => {
    const apply = mock(async () => ({ stats: { updated: 1 } }));
    const migration = defineMigration({
      id: "2026-01-01-ledger-done",
      phase: "post-deploy",
      risk: "low",
      description: "ledger finalization failure",
      dryRun: async () => ({ stats: {} }),
      apply,
    });

    const store: Record<string, Record<string, unknown>> = {};
    const failedMarks: UpdateCommand[] = [];

    const docClient = {
      send: mock(async (command: GetCommand | PutCommand | UpdateCommand) => {
        if (command instanceof GetCommand) {
          const key = command.input.Key?.migrationId as string;
          return { Item: store[key] };
        }
        if (command instanceof PutCommand) {
          const item = command.input.Item as Record<string, unknown>;
          const migrationId = item.migrationId as string;
          store[migrationId] = { ...item };
          return {};
        }
        if (command instanceof UpdateCommand) {
          const values = command.input.ExpressionAttributeValues ?? {};
          if (values[":failed"]) {
            failedMarks.push(command);
            const migrationId = command.input.Key?.migrationId as string;
            store[migrationId] = {
              ...store[migrationId],
              status: "failed",
            };
          }
          if (values[":done"]) {
            throw new Error("ledger write failed");
          }
          return {};
        }
        throw new Error("unexpected command");
      }),
    };

    const result = await runSingleMigration({
      migration,
      mode: "apply",
      env: testEnv(),
      docClient: docClient as never,
      dynamoClient: {} as never,
      migrationsTableName: "ledger",
    });

    expect(apply).toHaveBeenCalled();
    expect(failedMarks).toHaveLength(0);
    expect(store["2026-01-01-ledger-done"]?.status).toBe("running");
    expect(result.exitCode).toBe(1);
    expect(result.row.status).toBe("ledger-finalization-failed");
    expect(result.row.statsSummary).toContain("ledger finalization failed");
  });
});

describe("runDeployPhase", () => {
  it("stops the phase when a migration fails without running later ones", async () => {
    const applySecond = mock(async () => ({ stats: { updated: 1 } }));
    const env = testEnv({ isEphemeralBranchStack: false });

    const ledgerStore: Record<string, Record<string, unknown>> = {};
    const docClient = {
      send: mock(async (command: GetCommand | PutCommand | UpdateCommand) => {
        if (command instanceof GetCommand) {
          const migrationId = command.input.Key?.migrationId as string;
          return { Item: ledgerStore[migrationId] };
        }
        if (command instanceof PutCommand) {
          const item = command.input.Item as Record<string, unknown>;
          const migrationId = item.migrationId as string;
          ledgerStore[migrationId] = { ...item };
          return {};
        }
        if (command instanceof UpdateCommand) {
          const migrationId = command.input.Key?.migrationId as string;
          const existing = ledgerStore[migrationId];
          const values = command.input.ExpressionAttributeValues ?? {};
          if (values[":failed"]) {
            ledgerStore[migrationId] = {
              ...existing,
              status: "failed",
            };
          }
          if (values[":done"]) {
            ledgerStore[migrationId] = {
              ...existing,
              status: "done",
              stats: values[":stats"],
            };
          }
          return {};
        }
        throw new Error("unexpected command");
      }),
    };

    const artifactsDir = mkdtempSync(
      path.join(tmpdir(), "migration-phase-artifacts-"),
    );
    try {
      const result = await runDeployPhase({
        phase: "post-deploy",
        env,
        autoApplyOnlyLowRisk: true,
        dynamoClient: {} as never,
        docClient: docClient as never,
        artifactsDir,
        loadMigrations: async () => [
          {
            filename: "2026-01-01-fail.ts",
            migration: defineMigration({
              id: "2026-01-01-fail",
              phase: "post-deploy",
              risk: "low",
              description: "fail",
              dryRun: async () => ({ stats: {} }),
              apply: async () => {
                throw new Error("boom");
              },
            }),
          },
          {
            filename: "2026-01-02-next.ts",
            migration: defineMigration({
              id: "2026-01-02-next",
              phase: "post-deploy",
              risk: "low",
              description: "next",
              dryRun: async () => ({ stats: {} }),
              apply: applySecond,
            }),
          },
        ],
        checkTableExists: async () => true,
        checkDomainTablesExist: async () => true,
      });

      expect(applySecond).not.toHaveBeenCalled();
      expect(result.exitCode).toBe(1);
      expect(result.markdown).toContain("Stopped post-deploy phase");
      expect(result.rows).toHaveLength(1);
      expect(
        existsSync(path.join(artifactsDir, `post-deploy-${env.slug}.json`)),
      ).toBe(true);
    } finally {
      rmSync(artifactsDir, { recursive: true, force: true });
    }
  });

  it("skips pre-deploy on ephemeral stacks when ledger is missing", async () => {
    const env = testEnv({ isEphemeralBranchStack: true });
    const artifactsDir = mkdtempSync(
      path.join(tmpdir(), "migration-ephemeral-"),
    );
    try {
      const result = await runDeployPhase({
        phase: "pre-deploy",
        env,
        autoApplyOnlyLowRisk: true,
        dynamoClient: {} as never,
        docClient: {} as never,
        artifactsDir,
        loadMigrations: async () => [
          {
            filename: "2026-01-01-expand.ts",
            migration: defineMigration({
              id: "2026-01-01-expand",
              phase: "pre-deploy",
              risk: "low",
              description: "expand",
              dryRun: async () => ({ stats: {} }),
              apply: async () => ({ stats: { updated: 1 } }),
            }),
          },
        ],
        checkTableExists: async () => false,
        checkDomainTablesExist: async () => true,
      });

      expect(result.exitCode).toBe(0);
      expect(result.markdown).toContain("Ephemeral branch stack");
    } finally {
      rmSync(artifactsDir, { recursive: true, force: true });
    }
  });
});
