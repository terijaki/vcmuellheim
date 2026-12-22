import { setDefaultTimeout } from "bun:test";

// Match the previous Vitest `testTimeout` (30s) — Bun's default is 5s.
setDefaultTimeout(30_000);

// Quiet jsii deprecation noise from aws-cdk-lib in stack unit tests.
process.env.JSII_DEPRECATED ??= "quiet";

// Default table / URL names used by unit tests that do not set their own.
process.env.CONTENT_TABLE_NAME ??= "test-content-table";
process.env.SAMS_TABLE_NAME ??= "test-sams-table";
process.env.SOCIAL_TABLE_NAME ??= "test-social-table";
process.env.MIGRATIONS_TABLE_NAME ??= "test-migrations-table";
process.env.APP_BASE_URL ??= "https://test.vcmuellheim.de";
