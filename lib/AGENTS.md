# Infrastructure & Backend Guidelines

This file provides instructions specific to the `lib/` directory, which contains AWS CDK stacks and the database layer.

## Structure

- `lib/*-stack.ts` — AWS CDK stack definitions (one file per stack):
  - `lib/webapp-stack.ts` — Unified TanStack Start webapp (Nitro Lambda, CloudFront, S3)
  - `lib/content-db-stack.ts` — DynamoDB tables for content (news, events, teams, members, sponsors, bus, locations, users, auth) plus the migrations ledger table
- `migrations/` — DynamoDB migration modules and runner (`bun run db:migrate`)
- `lib/sams-stack.ts` — SAMS provider consumer (SQS + processor Lambda + DynamoDB projections)
  - `lib/social-media-stack.ts` — Behold Instagram feed sync (Lambda + social DynamoDB table)
  - `lib/media-stack.ts` — S3 bucket + CloudFront distribution for media assets; Bun image processor Lambda (`VcmBunFunction` with `bundleMode: "compile"`)
  - `lib/buntime-stack.ts` — Account-scoped Bun Lambda runtime layer (still used by `bundleMode: "layer"`; image processor no longer attaches it)
  - `lib/cloudfront-certificate-stack.ts` — Account-scoped us-east-1 ACM cert for CloudFront (DNS-validated via Route 53; included in `cdk deploy --all`, omitted on destroy)
  - `lib/dns-stack.ts` — Route53 hosted zones and DNS records
  - `lib/monitoring-stack.ts` — CloudWatch alarms and SNS topics (production only)
  - `lib/budget-stack.ts` — AWS Billing and cost alerts (prod + shared-dev only)
- `lib/db/` — DynamoDB client, schemas, repositories, and types
- `bin/cdk.ts` — CDK app entry point that instantiates all stacks

## Key files to reference

- CDK entry: `bin/cdk.ts`
- Account-baseline stacks: `BudgetStack` deploys for **prod** and **shared dev** (`main` / empty sanitized branch) only — not on feature-branch deploys. `MonitoringStack` deploys for **prod** only. See `shouldDeployAccountOpsStacks` in `utils/cdk-deploy.ts`. `CloudFrontCertificateStack` is account-scoped (us-east-1), included in every `cdk deploy --all`, and omitted when `CDK_DESTROY=true` — see `shouldDeployCloudFrontCertificateStack`.
- Active stacks: `lib/webapp-stack.ts`, `lib/content-db-stack.ts`, `lib/sams-stack.ts`, `lib/social-media-stack.ts`, `lib/media-stack.ts`, `lib/buntime-stack.ts`, `lib/cloudfront-certificate-stack.ts`, `lib/dns-stack.ts`, `lib/monitoring-stack.ts`, `lib/budget-stack.ts`
- DB client: `lib/db/client.ts` (DynamoDB DocumentClient)
- DB schemas: `lib/db/schemas.ts` (Zod schemas for all entities)
- DB repositories: `lib/db/repositories.ts` (repository pattern for CRUD + queries)
- DB types: `lib/db/types.ts` (derived types from schemas)

## CDK conventions

- Use AWS SSO for authentication. Authenticate with your configured SSO session and export credentials for the appropriate profile before running CDK commands — see `docs/SETUP.md` for setup instructions.
- Dev CDK commands use the `vcm-dev` profile; prod commands use the `vcm-prod` profile.
- Before deploying, always run `bun run cdk:synth:all` and `bun run cdk:diff` to verify changes.
- Deploy a single stack: `bun run cdk:deploy {StackName}`
- Deploy all stacks: `bun run cdk:deploy:all`
- Scheduled tasks use EventBridge constructs — see existing stacks for patterns.

## Integration points / external services

- **AWS:** CDK stacks create Lambdas, DynamoDB tables, S3 buckets, and Cognito resources. Use the `vcm-dev` profile for dev and `vcm-prod` for prod.
- **SAMS:** Consume `sams-provider` events via SQS (`sams-provider-events` package). Persist and serve DynamoDB projections only — do not call the SAMS REST API or depend on `sams-rest-v2`. Club logos use the provider `logoUrl` as `logoImageLink` (no S3 re-upload) and are served via `/api/sams/logos?clubUuid=` (CloudFront-cached). Live ticker stays on `backend.sams-ticker.de`.
- **Background/schedulers:** EventBridge rules are defined in CDK constructs.

## DB conventions

- DynamoDB access goes through repository modules:
  - Content table: DocumentClient repositories in `lib/db/repositories/`
  - SAMS table: `lib/sams/repositories/`
  - Social table item repos: `lib/social/` (e.g. Behold feed cache)
- Shared Zod schemas live in `lib/db/schemas.ts` — update schemas and repositories together.
- Use `lib/db/types.ts` for shared DB-related types.

## Server functions (replacing tRPC)

The webapp uses **TanStack React Start server functions** instead of tRPC. All data fetching is server-side rendered in `app/src/server/functions/`:

- Each server function is a `createServerFn()` with optional middleware (`requireAuthMiddleware`) and input validators (Zod).
- Results are used via React Query hooks under `app/src/hooks/dataQueries.ts`.
- Server-only logic (DynamoDB, AWS SDK, etc.) belongs in `*.server.ts` files — see `app/AGENTS.md` for the full file-layout convention.
- This approach eliminates the need for a separate tRPC API layer.

## Testing

- Stack unit tests live alongside stack files (e.g., `lib/sams-stack.test.ts`).
- Use `aws-sdk-client-mock` for AWS SDK calls in tests.
- Run tests: `bun run test`
