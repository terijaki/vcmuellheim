/** Filename pattern for migration modules (must match migration `id`). */
export const MIGRATION_FILENAME_PATTERN =
  /^\d{4}-\d{2}-\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*\.ts$/;

export const MIGRATION_ID_PATTERN =
  /^\d{4}-\d{2}-\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * Domain DynamoDB tables used to detect a provisioned application stack.
 * Names are resolved via `compute*TableName` in `lib/db/env.ts`.
 */
export const DOMAIN_TABLE_KINDS = ["content", "social", "sams"] as const;

export type DomainTableKind = (typeof DOMAIN_TABLE_KINDS)[number];

/** Default CI/local artifacts directory (non-dotted so Actions uploads it). */
export const DEFAULT_MIGRATION_ARTIFACTS_DIR = "migration-artifacts";
