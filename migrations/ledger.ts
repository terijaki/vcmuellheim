import { ConditionalCheckFailedException } from "@aws-sdk/client-dynamodb";
import {
  GetCommand,
  PutCommand,
  UpdateCommand,
  type DynamoDBDocumentClient,
} from "@aws-sdk/lib-dynamodb";
import type {
  MigrationPhase,
  MigrationRisk,
  MigrationStats,
} from "./define-migration";

export type MigrationLedgerStatus = "running" | "done" | "failed";

export type MigrationLedgerItem = {
  migrationId: string;
  status: MigrationLedgerStatus;
  phase: MigrationPhase;
  risk: MigrationRisk;
  startedAt: string;
  appliedAt?: string;
  failedAt?: string;
  gitSha?: string;
  stats?: MigrationStats;
  error?: string;
};

export class MigrationLedgerConflictError extends Error {
  readonly migrationId: string;
  readonly existingStatus: MigrationLedgerStatus | "missing";

  constructor(
    message: string,
    migrationId: string,
    existingStatus: MigrationLedgerStatus | "missing",
  ) {
    super(message);
    this.name = "MigrationLedgerConflictError";
    this.migrationId = migrationId;
    this.existingStatus = existingStatus;
  }
}

function isConditionalCheckFailed(error: unknown): boolean {
  if (error instanceof ConditionalCheckFailedException) return true;
  return (
    error instanceof Error && error.name === "ConditionalCheckFailedException"
  );
}

export async function getLedgerItem(
  docClient: DynamoDBDocumentClient,
  tableName: string,
  migrationId: string,
): Promise<MigrationLedgerItem | undefined> {
  const response = await docClient.send(
    new GetCommand({
      TableName: tableName,
      Key: { migrationId },
      ConsistentRead: true,
    }),
  );
  if (!response.Item) return undefined;
  return response.Item as MigrationLedgerItem;
}

export type AcquireLockResult =
  | { outcome: "acquired" }
  | { outcome: "already-done" }
  | { outcome: "blocked-running" };

export async function acquireMigrationLock(
  docClient: DynamoDBDocumentClient,
  tableName: string,
  options: {
    migrationId: string;
    phase: MigrationPhase;
    risk: MigrationRisk;
    gitSha?: string;
    startedAt: string;
  },
): Promise<AcquireLockResult> {
  const existing = await getLedgerItem(
    docClient,
    tableName,
    options.migrationId,
  );
  if (existing?.status === "done") {
    return { outcome: "already-done" };
  }
  if (existing?.status === "running") {
    return { outcome: "blocked-running" };
  }

  const item: MigrationLedgerItem = {
    migrationId: options.migrationId,
    status: "running",
    phase: options.phase,
    risk: options.risk,
    startedAt: options.startedAt,
    gitSha: options.gitSha,
  };

  try {
    await docClient.send(
      new PutCommand({
        TableName: tableName,
        Item: item,
        ConditionExpression:
          "attribute_not_exists(migrationId) OR #status = :failed",
        ExpressionAttributeNames: { "#status": "status" },
        ExpressionAttributeValues: { ":failed": "failed" },
      }),
    );
    return { outcome: "acquired" };
  } catch (error) {
    if (isConditionalCheckFailed(error)) {
      const after = await getLedgerItem(
        docClient,
        tableName,
        options.migrationId,
      );
      if (after?.status === "done") {
        return { outcome: "already-done" };
      }
      if (after?.status === "running") {
        return { outcome: "blocked-running" };
      }
      throw new MigrationLedgerConflictError(
        `Could not acquire migration lock for ${options.migrationId} (concurrent update)`,
        options.migrationId,
        after?.status ?? "missing",
      );
    }
    throw error;
  }
}

export async function markMigrationDone(
  docClient: DynamoDBDocumentClient,
  tableName: string,
  migrationId: string,
  options: { appliedAt: string; stats: MigrationStats },
): Promise<void> {
  await docClient.send(
    new UpdateCommand({
      TableName: tableName,
      Key: { migrationId },
      ConditionExpression: "#status = :running",
      UpdateExpression:
        "SET #status = :done, appliedAt = :appliedAt, stats = :stats REMOVE #err, failedAt",
      ExpressionAttributeNames: { "#status": "status", "#err": "error" },
      ExpressionAttributeValues: {
        ":running": "running",
        ":done": "done",
        ":appliedAt": options.appliedAt,
        ":stats": options.stats,
      },
    }),
  );
}

export async function markMigrationFailed(
  docClient: DynamoDBDocumentClient,
  tableName: string,
  migrationId: string,
  options: { failedAt: string; error: string },
): Promise<void> {
  await docClient.send(
    new UpdateCommand({
      TableName: tableName,
      Key: { migrationId },
      ConditionExpression: "#status = :running",
      UpdateExpression:
        "SET #status = :failed, failedAt = :failedAt, #err = :error",
      ExpressionAttributeNames: { "#status": "status", "#err": "error" },
      ExpressionAttributeValues: {
        ":running": "running",
        ":failed": "failed",
        ":failedAt": options.failedAt,
        ":error": options.error,
      },
    }),
  );
}
