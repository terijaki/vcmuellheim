# vcmuellheim.de

Source code for the [VC Müllheim](https://vcmuellheim.de) website and infrastructure.

## Prerequisites

- [Bun 1.5.0](https://bun.com/) — package manager and native lint/format/typecheck (pinned in `.bun-version`, mirrored by `packageManager`)
- [AWS CLI v2](https://docs.aws.amazon.com/cli/latest/userguide/getting-started-install.html) — for AWS access
- [AWS CDK](https://docs.aws.amazon.com/cdk/v2/guide/getting-started.html) — for infrastructure deployments

## Getting started

```sh
bun install
```

Create a `.env.local` file at the repo root with the following environment variables (ask a maintainer for the values):

```sh
# CDK
CDK_ENVIRONMENT="dev"
CDK_BUDGET_ALERT_EMAIL="you@example.com"
CDK_MONITORING_ALERT_EMAIL="you@example.com"

# Auth
BETTER_AUTH_SECRET=""

# Sentry
SENTRY_AUTH_TOKEN=""
```

## AWS Authentication

This project uses **AWS SSO** with two accounts:

| Profile    | Account        | Purpose     |
| ---------- | -------------- | ----------- |
| `vcm-dev`  | `418553863544` | Development |
| `vcm-prod` | `041632640830` | Production  |

### Initial setup

Configure your AWS SSO session once in `~/.aws/config`:

```ini
[sso-session <your-session-name>]
sso_start_url = https://<your-sso-start-url>
sso_region = eu-central-1
sso_registration_scopes = sso:account:access

[profile vcm-dev]
sso_session = <your-session-name>
sso_account_id = 418553863544
sso_role_name = DeveloperAdministratorAccess
region = eu-central-1

[profile vcm-prod]
sso_session = <your-session-name>
sso_account_id = 041632640830
sso_role_name = DeveloperAdministratorAccess
region = eu-central-1
```

### Authenticating before development

Once per day (when credentials expire), log in and export credentials into your shell:

```sh
# 1. Refresh the SSO session (opens browser)
aws sso login --sso-session <your-session-name>

# 2. Export credentials for the dev account into your shell
eval "$(aws configure export-credentials --profile vcm-dev --format env)"
export AWS_PROFILE=vcm-dev
export AWS_REGION=eu-central-1
```

After this, all `bun run cdk:*` and `bun run db:*` commands will use your dev account automatically.

For prod operations, replace `vcm-dev` with `vcm-prod` in step 2.

## Common commands

```sh
bun run dev         # Start local dev server (secrets via varlock)
bun run dev:app     # Start local dev server without secrets
bun lint && bun fmt --check && bun check   # Lint + format + typecheck
bun run test        # Run unit tests (`bun test`)
bun run verify      # Format/lint/typecheck + tests (full quality gate)

bun run db:seed         # POST /api/dev/seed on the deployed feature branch
bun run db:seed:sams    # Publish mock SAMS provider events (dev only)

Feature-branch CDK deploys run `db:seed` after stack deploy. The script calls `POST /api/dev/seed` with `Authorization: Bearer` set to the SHA-256 hex of the sanitized branch name (`BRANCH_NAME`). The route resets the content table, seeds fixtures, and rebuilds homepage snapshots. Prod CloudFront answers 404 for that path before the Lambda runs. Deployments without a branch name return 404 from the app.

bun run cdk:synth:all   # Synthesize CDK stacks (dev)
bun run cdk:diff        # Show changes vs deployed (dev)
bun run cdk:deploy:all  # Deploy all stacks (dev)
bun run cdk:deploy:prod # Deploy all stacks (prod, requires vcm-prod credentials)
```

## Bun runtime layer (image processing)

Image processing uses `Bun.Image` on a custom Lambda runtime. The Bun binary is published as an account-scoped layer via `BunTimeStack` — deploy **once per AWS account** before MediaStack can deploy:

```sh
# Dev account (418553863544)
bun run cdk:deploy:buntime

# Prod account (041632640830)
bun run cdk:deploy:buntime:prod
```

`BunTimeStack` is **not** part of `cdk deploy --all` or GitHub Actions. Feature-branch destroy workflows never include it. The layer ARN is stored in SSM at `/vcmuellheim/lambda/buntime-arn`. After buntime exists, deploy MediaStack and WebAppStack together so the webapp can invoke `vcm-bun-image-processor-*`.

## CloudFront ACM certificate (us-east-1)

CloudFront requires ACM certificates in `us-east-1`. `CloudFrontCertificateStack` creates a DNS-validated certificate (apex + wildcard) in that region, writes validation CNAMEs into the manually created Route 53 hosted zone, and publishes the ARN to SSM at `/vcmuellheim/acm/cloudfront-certificate-arn` (mirrored into `eu-central-1` for consumers).

Unlike `BunTimeStack`, this stack **is** part of `cdk deploy --all` (and GitHub Actions). It is account-scoped (`CloudFrontCertificateStack-Dev` / `-Prod`), has termination protection, and is omitted when `CDK_DESTROY=true` so feature-branch cleanup never destroys it.

`WebAppStack` and `MediaStack` each read this SSM parameter directly in `eu-central-1`, after `CloudFrontCertificateStack` has deployed. `DnsStack` does not export the certificate ARN.

An earlier version of this change exported the certificate ARN from `DnsStack`. The deployment workflow runs `bun ./scripts/migrate-cloudfront-certificate-export.ts` before `cdk deploy --all`. If that legacy export exists, the script updates the existing consumer stacks first so they stop importing it; the subsequent full deployment then removes the export. Run the same script before a local deployment of an environment that still has the legacy export.

**Prerequisite:** CDK bootstrap in `us-east-1` for both the prod and dev accounts (in addition to `eu-central-1`):

```sh
# Dev
CDK_ENVIRONMENT=dev bunx cdk bootstrap aws://418553863544/us-east-1

# Prod
CDK_ENVIRONMENT=prod bunx cdk bootstrap aws://041632640830/us-east-1
```

## GitHub Actions / CI

### How deployments work

| Branch    | AWS account | Role secret         |
| --------- | ----------- | ------------------- |
| `main`    | prod        | `AWS_ROLE_ARN_PROD` |
| any other | dev         | `AWS_ROLE_ARN_DEV`  |

Feature-branch deploys create branch-scoped app stacks only. **Budget** and **Monitoring** stacks are account-baseline resources and deploy for prod and shared dev (`main`) — not per feature branch.

Deployments use OIDC — no long-lived access keys. The trust policies are in:

- `github-actions-trust-policy.json` — prod account (`041632640830`)
- `github-actions-trust-policy-dev.json` — dev account (`418553863544`)

### Required repository secrets

| Secret              | Description                                             |
| ------------------- | ------------------------------------------------------- |
| `AWS_ROLE_ARN_DEV`  | ARN of the GitHub Actions OIDC role in the dev account  |
| `AWS_ROLE_ARN_PROD` | ARN of the GitHub Actions OIDC role in the prod account |

Application and deployment environment values such as `BETTER_AUTH_SECRET` and `CDK_BUDGET_ALERT_EMAIL` are **not** stored as GitHub repository secrets. GitHub Actions assumes the appropriate AWS role via OIDC, then Varlock loads those values from AWS SSM Parameter Store / AWS Secrets Manager as defined by the environment schema.
