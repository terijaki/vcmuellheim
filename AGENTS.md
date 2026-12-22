# Project Guidelines

This file provides instructions for AI coding agents working in this repository.
Subfolder-level `AGENTS.md` files contain additional context for specific areas of the codebase.

## Quick Overview

- **Unified monorepo** with bun workspaces: `app` (single TanStack Start app + Nitro backend).
- **Frontend & SSR:** TanStack Start with file-based routes, Mantine UI components — see [`app/AGENTS.md`](app/AGENTS.md).
- **Server functions:** Nitro-backed server functions under `app/src/server/functions/` — use the `*.ts` / `*.server.ts` split documented in [`app/AGENTS.md`](app/AGENTS.md).
- **Backend/Infra:** AWS CDK (in `lib/`, `bin/cdk.ts`) producing WebApp Lambda, API Gateway, DynamoDB, S3 — see [`lib/AGENTS.md`](lib/AGENTS.md).
- **Background Lambdas:** Sync tasks, ICS/Sitemap/Social handlers under `lambda/` — see [`lambda/AGENTS.md`](lambda/AGENTS.md).
- **Shared runtime code:** `lib/db/` (repository layer), `lib/*-stack.ts` (CDK stacks), `lib/db/schemas.ts` (DB schemas).

## Commands you will use often

- **Install deps:** `bun install` at repo root.
- **Run webapp locally:**
  - `bun run dev` — start dev server with all secrets loaded from AWS SSM via varlock (requires AWS credentials, e.g. `aws sso login --profile vcm-dev`).
  - `bun run dev:app` — start dev server without secrets; auth endpoints will fail but other routes work.
- **Build:** `bun run build`.
- **Lint / format / typecheck:**
  - `bun lint`, `bun fmt --check`, `bun check` (or `bun run check:fix` to auto-fix)
  - `bun run verify` (combined format/lint/typecheck + tests)
- **Tests:** `bun test` / `bun run test` (`bun:test`; or `bun test <path/to/test>` for a single file). Playwright E2E stays on `bun run test:e2e`.
- **DB / scripts:** `bun run db:seed` (feature-branch seed API), `bun run db:seed:sams`
- **CDK:** `bun run cdk:synth:all`, `bun run cdk:deploy`, `bun run cdk:deploy:all` (dev scripts use AWS profile `vcm-dev`; prod scripts use `vcm-prod`). Authenticate via AWS SSO before running CDK commands — see `docs/SETUP.md` for setup instructions.
- **WebApp build prep:** `bun run build` (outputs `.output/` with Nitro server + static assets).

## Global codebase conventions

- **Formatting & linting:** Use Bun 1.5 native `bun lint` / `bun fmt` (configured in `bunfig.toml`). Run `bun lint && bun fmt --check && bun check` to validate, or `bun run check:fix` to auto-fix.
- **Strings & style:** double quotes, semicolons, 2-space indentation.
- **Auth docs:** better-auth LLM documentation is available at https://better-auth.com/llms.txt.
- **Types:** prefer `import type` where applicable; keep `tsconfig.json` settings in mind when adding exports.
  - **CRITICAL:** Never cast as `unknown` or `any` — instead, find proper type-safe patterns using TypeScript's type system. For Zod schemas, use `z.infer<>` to derive proper types, use object spreading with conditional properties, or build updates incrementally with proper intermediate types.
- **Dates:** use `dayjs` (project-wide convention — do not introduce other date libraries).
- **Iteration patterns:** prefer `for...of` over `.forEach` in shared code.
- **Avoid adding new dependencies** without strong justification — prefer reusing packages listed in `package.json` catalog.
- **Environment variables:** use Varlock (https://varlock.dev/llms.txt.) for secure management of secrets and environment variables. Avoid hardcoding sensitive values or using `.env` files.

## DynamoDB data migrations

- Prefer **read-path compatibility** and **expand-and-contract** schema changes so production rarely needs a one-off data migration.
- When a backfill or data migration is genuinely required, add `migrations/<YYYY-MM-DD>-<slug>.ts` with `defineMigration({ id, phase, risk, description, reason?, dryRun, apply })` instead of ad-hoc `[DO NOT MERGE]` scripts.
- Register **expand** / backfill steps as `risk: "low"` (`pre-deploy` or `post-deploy` as appropriate) so deploy workflows auto-run them with ledger locking on the dedicated `migrations` DynamoDB table.
- Register **destructive** or contract steps as `risk: "high"` with a non-empty `reason` (risk + rollback). They never auto-apply; run **Run DynamoDB migration** (`workflow_dispatch`) dry-run → owner approval → apply. PRs that touch `migrations/**` (including high-risk migration modules) receive the `critical-path` label.

## What NOT to change / be cautious about

- Don't change project-wide Bun, Vite, or CDK bootstrapping without coordinating — these affect CI and deployments.
- Avoid introducing new runtime dependencies lightly; prefer reusing packages listed in `package.json` catalog.

## When creating code suggestions

- Keep edits minimal and focused: follow existing file patterns (imports, export shapes, naming).
- Prefer small, reviewable PRs that change one area (frontend, lambda, or infra) at a time.
- When updating infra (`lib/*.ts`), include `cdk synth` output notes and required context (e.g., environment variables, AWS profile).

## Agent skills

### Issue tracker

Issues are tracked in this repository's GitHub Issues, and external pull requests are also treated as a triage request surface. See `docs/agents/issue-tracker.md`.

### Triage labels

The triage workflow uses the canonical label vocabulary as-is: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, and `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

This repository is configured as single-context: root `CONTEXT.md` and `docs/adr` are the domain sources. See `docs/agents/domain.md`.

## PR merge gate

Order:

1. Implement; CI green.
2. Comment `bugbot run` once when the PR is truly ready (Bugbot runs only when mentioned; never on an already-reviewed commit; rerun only after a substantial fix).
3. Collect all Bugbot and CI findings and fix them in one batch.
4. Independent review of the final commit by a fresh, separate agent on the Auto model that did not write the code. It posts a short report in the PR, with no personal names and no mention of who reviewed or wrote it, covering: what the PR does (including what the diff doesn't spell out); the safety fact (the one fact it is safe because of, marked proven by a test or script, or unproven); blast radius; damage if wrong and who would notice; complexity (small/medium/large, should it have been split); door type (two-way = revert/redeploy undoes it; one-way = data migration or deletion, schema change, breaking API change, messages to users, production permissions); testing needed; whether all Bugbot findings were handled; verdict (approve or changes needed) plus risk tier. Changes needed → fix in one batch and rerun the review on the new final commit.
5. Merge or hand over by tier.

Risk tiers:

- **Low** = two-way door with small blast radius: the Engineering agent may merge once CI is green, the review approves, and needed testing is done.
- **High** = one-way door, large blast radius, or high complexity: hand to the owner, who merges.
- **Critical path** = any change to auth and sign-in, payments and billing, permissions and roles, personal data, or secrets: an agent never merges it; the owner always merges; such PRs get the `critical-path` label. If Engineering and reviewer disagree on the tier, the higher one wins.

Critical-path paths in this repository (keep identical to `.cursor/rules/pr-merge-gate.mdc` and `.github/workflows/critical-path-label.yml`). Admin UI under `app/src/routes/admin/` and `app/src/components/admin/` is not listed: access control and personal-data protection are enforced by server functions and APIs, not by the frontend routes/components.

- `app/src/auth/**` — Better Auth server config, member adapter, OTP, session secondary storage
- `app/src/routes/api/auth/**` — public Better Auth HTTP handler
- `app/src/middleware.ts` — session / requireAuth / requireAdmin middleware
- `app/src/lib/auth-*.ts` — auth client and Admin/login/API-key route guards
- `app/src/lib/root-session*` — root session resolution over httpOnly cookies
- `app/src/server/functions/session*` — session mapping and `authRole` exposure
- `app/src/routes/api/admin/**` — Bearer API-key CMS API (includes registration dumps)
- `app/src/server/functions/admin-api/**` — Admin API auth helpers and handlers
- `app/src/server/api-keys*` — API-key minting, hashing, Bearer verification
- `app/src/server/functions/api-keys.ts` — Admin-only API-key CRUD server functions
- `app/src/server/openapi/**` — Admin CMS OpenAPI (documents auth/scopes)
- `app/src/server/functions/members*` — member CRUD, `authRole`, `privateEmail` (privilege + PII)
- `app/src/server/functions/member-alias*` — proxy-email aliases for mail + auth lookup
- `app/src/server/functions/volunteer*` — volunteer signup/verify/email; DOB, phone, emergency contact
- `app/src/server/functions/bus*` — authenticated CMS bus booking handlers (driver name, booking comments)
- `app/src/routes/_layout/e.$uuid.tsx` — public volunteer signup form (collects personal data)
- `app/src/server/functions/upload*` — auth-gated S3 presigned upload URLs
- `app/src/server/queries.ts` — member lookups by private/proxy email (OTP routing)
- `app/src/routes/api/dev/seed.ts` — feature-branch seed endpoint that can grant CMS Admin
- `lib/db/schemas.ts` — member, API-key, volunteer signup/token schemas
- `lib/db/types.ts` — types derived from those schemas
- `lib/db/content-keys*` — Dynamo keying for members, emails, API keys, auth-adjacent entities
- `lib/db/repositories/member-repository.ts` — member + private/proxy email index access
- `lib/db/repositories/content-entities-repository.ts` — API keys + volunteer signup/token persistence
- `lib/fixture-seed/cms-admin*` — seeds/grants CMS Admin role
- `lib/content-db-stack*` — content Dynamo table (auth storage, members, signups, API keys)
- `lib/webapp-stack*` — injects `BETTER_AUTH_SECRET`, SES/Dynamo/S3 IAM grants
- `lib/mail-stack*` — inbound mail infra + IAM; forwards to `privateEmail`
- `lambda/mail/**` — mail-forward Lambda resolving aliases → private destinations
- `lib/sams-stack*` — cross-account EventBridge→SQS IAM / consumer privileges
- `lib/sams-provider-env.ts` — provider account/role ARNs for cross-account delivery
- `lib/social-media-stack*` — wires sensitive `BEHOLD_FEED_URL` into Lambda
- `lib/construct/**` — shared Lambda constructs reading SSM / applying IAM
- `bin/cdk.ts` — CDK app entry: stack graph and env wiring
- `.env.schema` — Varlock schema for secrets (`BETTER_AUTH_SECRET`, tokens) via SSM
- `env.d.ts` — generated typed env surface from `.env.schema`
- `docs/github-actions-trust-policy*.json` — OIDC trust policy templates for GitHub→AWS roles
- `.github/workflows/**` — deploy/destroy workflows using OIDC role ARNs and Varlock
- `utils/seed-access*` — feature-branch seed bearer token auth
- `scripts/db-seed*.ts` — seed scripts that can grant Admin / write content DB
- `migrations/**` — DynamoDB migration modules, runner, and ledger helpers
