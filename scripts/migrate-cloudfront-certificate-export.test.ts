import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import {
  migrateCloudFrontCertificateExport,
  type MigrationCommands,
} from "./migrate-cloudfront-certificate-export";

const dns = "DnsStack-Dev-feat-acm";
const media = "MediaStack-Dev-feat-acm";
const webapp = "WebAppStack-Dev-feat-acm";

type Stack = NonNullable<ReturnType<MigrationCommands["describeStack"]>>;

function legacyDns(): Stack {
  return {
    StackStatus: "UPDATE_ROLLBACK_COMPLETE",
    Outputs: [
      {
        OutputKey:
          "ExportsOutputRefSsmParameterValuevcmuellheimacmcloudfrontcertificatearnC96584B6F00A464EAD1953AFF4B05118Parameter023893D4",
        ExportName: `${dns}:ExportsOutputRefSsmParameterValuevcmuellheimacmcloudfrontcertificatearnC96584B6F00A464EAD1953AFF4B05118Parameter023893D4`,
      },
    ],
  };
}

function runMigration(
  stacks: Map<string, Stack>,
  args = { isProd: false, branch: "feat-acm" },
  failOn?: string,
) {
  const deployments: string[] = [];
  const commands: MigrationCommands = {
    describeStack: (name) => stacks.get(name),
    deployExclusively: (names) => {
      for (const name of names) {
        deployments.push(name);
        if (name === failOn) {
          throw new Error(`Failed to deploy ${name}`);
        }
      }
    },
  };
  return {
    deployments,
    execute: () => migrateCloudFrontCertificateExport(args, commands),
  };
}

describe("legacy CloudFront certificate export migration", () => {
  it("updates existing consumers exclusively before the normal deployment", () => {
    const migration = runMigration(
      new Map<string, Stack>([
        [dns, legacyDns()],
        [media, { StackStatus: "UPDATE_COMPLETE" }],
        [webapp, { StackStatus: "UPDATE_COMPLETE" }],
      ]),
    );

    migration.execute();

    expect(migration.deployments).toEqual([
      "CloudFrontCertificateStack-Dev",
      media,
      webapp,
    ]);
  });

  it("uses the normal deployment for a first feature-branch deploy", () => {
    const migration = runMigration(new Map());
    migration.execute();
    expect(migration.deployments).toEqual([]);
  });

  it("uses the normal deployment for production and future deployments without the legacy export", () => {
    const prod = runMigration(
      new Map<string, Stack>([
        ["DnsStack-Prod", { StackStatus: "UPDATE_COMPLETE" }],
      ]),
      { isProd: true, branch: "" },
    );
    prod.execute();
    expect(prod.deployments).toEqual([]);

    const migrated = runMigration(
      new Map<string, Stack>([[dns, { StackStatus: "UPDATE_COMPLETE" }]]),
    );
    migrated.execute();
    expect(migrated.deployments).toEqual([]);
  });

  it("skips consumers that do not exist yet", () => {
    const migration = runMigration(
      new Map<string, Stack>([
        [dns, legacyDns()],
        [media, { StackStatus: "CREATE_COMPLETE" }],
        [webapp, { StackStatus: "REVIEW_IN_PROGRESS" }],
      ]),
    );
    migration.execute();
    expect(migration.deployments).toEqual([
      "CloudFrontCertificateStack-Dev",
      media,
    ]);
  });

  it("stops when a consumer migration fails", () => {
    const migration = runMigration(
      new Map<string, Stack>([
        [dns, legacyDns()],
        [media, { StackStatus: "UPDATE_COMPLETE" }],
        [webapp, { StackStatus: "UPDATE_COMPLETE" }],
      ]),
      { isProd: false, branch: "feat-acm" },
      media,
    );
    expect(migration.execute).toThrow(`Failed to deploy ${media}`);
    expect(migration.deployments).toEqual([
      "CloudFrontCertificateStack-Dev",
      media,
    ]);
  });

  it("runs the migration before deploying all stacks in GitHub Actions", () => {
    const workflow = readFileSync(
      new URL("../.github/workflows/cdk-deploy.yml", import.meta.url),
      "utf8",
    );
    const migration = workflow.indexOf(
      "bun ./scripts/migrate-cloudfront-certificate-export.ts",
    );
    const deploy = workflow.indexOf(
      "bunx cdk deploy --require-approval never --all",
    );
    expect(migration).toBeGreaterThan(-1);
    expect(deploy).toBeGreaterThan(migration);
  });
});
