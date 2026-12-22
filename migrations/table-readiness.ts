import {
  DescribeTableCommand,
  ResourceNotFoundException,
} from "@aws-sdk/client-dynamodb";
import type { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import type { MigrationRunnerEnv } from "./env";

export async function dynamoTableExists(
  dynamoClient: DynamoDBClient,
  tableName: string,
): Promise<boolean> {
  try {
    await dynamoClient.send(new DescribeTableCommand({ TableName: tableName }));
    return true;
  } catch (error) {
    if (error instanceof ResourceNotFoundException) {
      return false;
    }
    if (error instanceof Error && error.name === "ResourceNotFoundException") {
      return false;
    }
    throw error;
  }
}

export function resolveDomainTableNames(env: MigrationRunnerEnv): string[] {
  return [env.contentTableName, env.socialTableName, env.samsTableName];
}

/** True when at least one domain table exists (stack was deployed before). */
export async function anyDomainTableExists(
  dynamoClient: DynamoDBClient,
  env: MigrationRunnerEnv,
): Promise<boolean> {
  for (const tableName of resolveDomainTableNames(env)) {
    if (await dynamoTableExists(dynamoClient, tableName)) {
      return true;
    }
  }
  return false;
}

export type PreDeployLedgerReadiness =
  | { action: "proceed" }
  | { action: "no-op"; reason: string }
  | { action: "fail"; reason: string };

/**
 * Pre-deploy bootstrap: before the migrations ledger table exists, avoid failing
 * fresh stacks while still failing on production/shared-dev when domain data exists
 * without a ledger.
 */
export function evaluatePreDeployLedgerReadiness(options: {
  migrationsTableExists: boolean;
  domainTablesExist: boolean;
  preDeployMigrationCount: number;
  /** When true, missing ledger on an already-deployed stack skips pre-deploy until CDK creates the table. */
  ephemeralPrBranchStack?: boolean;
}): PreDeployLedgerReadiness {
  if (options.migrationsTableExists) {
    return { action: "proceed" };
  }

  if (options.preDeployMigrationCount === 0) {
    return {
      action: "no-op",
      reason:
        "No pre-deploy migrations registered and migrations ledger table does not exist yet",
    };
  }

  if (!options.domainTablesExist) {
    return {
      action: "no-op",
      reason:
        "Migrations ledger table does not exist yet and no domain tables are provisioned (fresh stack bootstrap)",
    };
  }

  if (options.ephemeralPrBranchStack) {
    return {
      action: "no-op",
      reason:
        "Ephemeral branch stack does not have the migrations ledger table yet; skipping pre-deploy until CDK creates it",
    };
  }

  return {
    action: "fail",
    reason:
      "Domain DynamoDB tables exist but the migrations ledger table is missing — refusing to run pre-deploy migrations (ledger must be provisioned before data migrations)",
  };
}
