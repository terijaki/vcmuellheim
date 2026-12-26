import { execFileSync } from "node:child_process";
import { z } from "zod";
import { getAccountScopedStackName, getCdkNaming } from "../utils/cdk-naming";
import { APP_HOME_REGION } from "../utils/cloudfront-certificate";
import { getSanitizedBranch } from "../utils/git";

const describeStacksSchema = z.object({
  Stacks: z.array(
    z.object({
      StackStatus: z.string().optional(),
      Outputs: z
        .array(
          z.object({
            OutputKey: z.string().optional(),
            ExportName: z.string().optional(),
          }),
        )
        .optional(),
    }),
  ),
});

type DeployedStack = z.infer<typeof describeStacksSchema>["Stacks"][number];

export interface MigrationCommands {
  describeStack(stackName: string): DeployedStack | undefined;
  deployExclusively(stackNames: string[]): void;
}

const legacyExportSuffix =
  "ExportsOutputRefSsmParameterValuevcmuellheimacmcloudfrontcertificatearn";

/**
 * Move existing consumers off the legacy DnsStack export before the normal
 * deployment removes that export. CloudFormation cannot remove an export that
 * another stack still imports.
 */
export function migrateCloudFrontCertificateExport(
  args: { isProd: boolean; branch: string },
  commands: MigrationCommands,
): void {
  const { stackName } = getCdkNaming(args.isProd, args.branch);
  const dnsStackName = stackName("DnsStack");
  const dns = commands.describeStack(dnsStackName);
  const hasLegacyExport = dns?.Outputs?.some((output) =>
    output.ExportName?.startsWith(`${dnsStackName}:${legacyExportSuffix}`),
  );

  if (!hasLegacyExport) {
    console.log("No legacy CloudFront certificate export found.");
    return;
  }

  const consumers: string[] = [];
  for (const consumer of [stackName("MediaStack"), stackName("WebAppStack")]) {
    const deployed = commands.describeStack(consumer);
    if (deployed && deployed.StackStatus !== "REVIEW_IN_PROGRESS") {
      consumers.push(consumer);
    }
  }

  if (consumers.length === 0) {
    return;
  }

  console.log(
    `Migrating ${consumers.join(" and ")} to read the CloudFront certificate directly from SSM.`,
  );
  commands.deployExclusively([
    getAccountScopedStackName("CloudFrontCertificateStack", args.isProd),
  ]);
  // MediaStack provides resources used by WebAppStack.
  for (const consumer of consumers) {
    commands.deployExclusively([consumer]);
  }
}

function describeStack(stackName: string): DeployedStack | undefined {
  try {
    const output = execFileSync(
      "aws",
      [
        "cloudformation",
        "describe-stacks",
        "--region",
        process.env.CDK_REGION || APP_HOME_REGION,
        "--stack-name",
        stackName,
        "--output",
        "json",
      ],
      { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
    );
    return describeStacksSchema.parse(JSON.parse(output)).Stacks[0];
  } catch (error) {
    if (error instanceof Error && "stderr" in error) {
      const stderr = String(error.stderr);
      if (
        stderr.includes("ValidationError") &&
        stderr.includes(`Stack with id ${stackName} does not exist`)
      ) {
        return undefined;
      }
      process.stderr.write(stderr);
    }
    throw error;
  }
}

function deployExclusively(stackNames: string[]): void {
  execFileSync(
    "bunx",
    [
      "cdk",
      "deploy",
      ...stackNames,
      "--exclusively",
      "--require-approval",
      "never",
    ],
    { stdio: "inherit" },
  );
}

if (import.meta.main) {
  migrateCloudFrontCertificateExport(
    {
      isProd: process.env.CDK_ENVIRONMENT === "prod",
      branch: getSanitizedBranch(),
    },
    { describeStack, deployExclusively },
  );
}
