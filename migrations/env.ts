import {
  computeContentTableName,
  computeMigrationsTableName,
  computeSamsDataTableName,
  computeSocialTableName,
} from "@/lib/db/env";
import { getSanitizedBranch } from "@/utils/git";

export type CdkEnvironment = "prod" | "dev";

export type MigrationRunnerEnv = {
  environment: CdkEnvironment;
  /** Sanitized branch; empty on prod and shared-dev (main). */
  branch: string;
  isProd: boolean;
  /** Feature-branch stacks that are created/destroyed per PR. */
  isEphemeralBranchStack: boolean;
  /** Human-readable slug for summaries (`prod`, `dev`, `dev-<branch>`). */
  slug: string;
  contentTableName: string;
  socialTableName: string;
  samsTableName: string;
  migrationsTableName: string;
};

export function resolveCdkEnvironment(
  raw: string | undefined = process.env.CDK_ENVIRONMENT,
): CdkEnvironment {
  return raw === "prod" ? "prod" : "dev";
}

export function createMigrationRunnerEnv(options?: {
  environment?: CdkEnvironment;
  branch?: string;
}): MigrationRunnerEnv {
  const environment =
    options?.environment ?? resolveCdkEnvironment(process.env.CDK_ENVIRONMENT);
  const branch =
    options?.branch ?? (environment === "prod" ? "" : getSanitizedBranch());
  const isProd = environment === "prod";
  const isEphemeralBranchStack = !isProd && branch.length > 0;
  const slug = isProd ? "prod" : branch ? `dev-${branch}` : "dev";

  return {
    environment,
    branch,
    isProd,
    isEphemeralBranchStack,
    slug,
    contentTableName: computeContentTableName(environment, branch),
    socialTableName: computeSocialTableName(environment, branch),
    samsTableName: computeSamsDataTableName(environment, branch),
    migrationsTableName: computeMigrationsTableName(environment, branch),
  };
}
