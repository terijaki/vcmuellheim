import "varlock/auto-load";
import { ENV } from "varlock/env";
import {
  shouldDeployAccountOpsStacks,
  shouldDeployCloudFrontCertificateStack,
} from "@utils/cdk-deploy";
import {
  CLOUDFRONT_CERTIFICATE_REGION,
  getCloudFrontCertificateStackName,
} from "@utils/cloudfront-certificate";
import { getSanitizedBranch } from "@utils/git";
import { getCdkNaming } from "@utils/cdk-naming";
import * as cdk from "aws-cdk-lib";
import { DNS } from "@/project.config";
import { BudgetStack } from "../lib/budget-stack";
import { BunTimeStack } from "../lib/buntime-stack";
import { CloudFrontCertificateStack } from "../lib/cloudfront-certificate-stack";
import { ContentDbStack } from "../lib/content-db-stack";
import { DnsStack } from "../lib/dns-stack";
import { MailStack } from "../lib/mail-stack";
import { MediaStack } from "../lib/media-stack";
import { MonitoringStack } from "../lib/monitoring-stack";
import { SamsStack } from "../lib/sams-stack";
import { SocialMediaStack } from "../lib/social-media-stack";
import { WebAppStack } from "../lib/webapp-stack";

const app = new cdk.App();

const environment = ENV.CDK_ENVIRONMENT || "dev";
const isProd = environment === "prod";
const deployBuntime = process.env.CDK_DEPLOY_BUNTIME === "true";
const isDestroy = process.env.CDK_DESTROY === "true";
const appRegion = process.env.CDK_REGION || "eu-central-1";

const branch = getSanitizedBranch();
const deployAccountOpsStacks = shouldDeployAccountOpsStacks({ isProd, branch });
const deployCloudFrontCertificate = shouldDeployCloudFrontCertificateStack({
  isDestroy,
});

const commonStackProps = {
  env: {
    region: appRegion,
  },
  tags: {
    Environment: environment,
    ManagedBy: "AWS CDK",
    Branch: branch || "main",
  },
  stackProps: {
    environment,
    branch,
  },
};

if (deployBuntime) {
  const bunTimeStackName = isProd ? "BunTimeStack-Prod" : "BunTimeStack-Dev";
  new BunTimeStack(app, bunTimeStackName, {
    ...commonStackProps,
    description: `Bun ${environment} Lambda runtime layer (account-scoped)`,
    stackProps: { environment },
    terminationProtection: true,
  });
} else {
  // Environment-specific configuration
  const { stackName, envLabel } = getCdkNaming(isProd, branch);

  const contentDbStackName = stackName("ContentDbStack");
  const mediaStackName = stackName("MediaStack");
  const webappStackName = stackName("WebAppStack");
  const samsStackName = stackName("SamsStack");
  const socialMediaStackName = stackName("SocialMediaStack");
  const dnsStackName = stackName("DnsStack");
  const budgetStackName = stackName("BudgetStack");
  const monitoringStackName = stackName("MonitoringStack");
  const mailStackName = stackName("MailStack");

  const hostedZoneId = isProd ? DNS.prod.hostedZoneId : DNS.dev.hostedZoneId;
  const hostedZoneName = isProd
    ? DNS.prod.hostedZoneName
    : DNS.dev.hostedZoneName;

  let cloudFrontCertificateStack: CloudFrontCertificateStack | undefined;
  if (deployCloudFrontCertificate) {
    const cloudFrontCertificateStackName =
      getCloudFrontCertificateStackName(isProd);
    cloudFrontCertificateStack = new CloudFrontCertificateStack(
      app,
      cloudFrontCertificateStackName,
      {
        env: {
          region: CLOUDFRONT_CERTIFICATE_REGION,
        },
        tags: commonStackProps.tags,
        description: `CloudFront ACM certificate us-east-1 (${environment}, account-scoped)`,
        hostedZoneId,
        hostedZoneName,
        consumerRegion: appRegion,
        stackProps: { environment },
        terminationProtection: true,
      },
    );
  } else {
    console.warn(
      "⚠️  Skipping CloudFrontCertificateStack during destroy — account-scoped shared certificate must be retained.",
    );
  }

  const dnsStack = new DnsStack(app, dnsStackName, {
    ...commonStackProps,
    description: `DNS & Route53 (${envLabel})`,
    hostedZoneId,
    hostedZoneName,
    regionalCertificateArn: isProd
      ? DNS.prod.certificateArn
      : DNS.dev.certificateArn,
  });

  const contentDbStack = new ContentDbStack(app, contentDbStackName, {
    ...commonStackProps,
    description: `Content Database Tables (${envLabel})`,
  });

  const mediaStack = new MediaStack(app, mediaStackName, {
    ...commonStackProps,
    description: `Media Storage (S3) (${envLabel})`,
    hostedZone: dnsStack.hostedZone,
  });

  const socialMediaStack = new SocialMediaStack(app, socialMediaStackName, {
    ...commonStackProps,
    description: `Social Media API Services (${envLabel})`,
  });

  new SamsStack(app, samsStackName, {
    ...commonStackProps,
    description: `SAMS provider consumer (${envLabel})`,
    alertEmail: ENV.CDK_MONITORING_ALERT_EMAIL || ENV.CDK_BUDGET_ALERT_EMAIL,
  });

  const webappStack = new WebAppStack(app, webappStackName, {
    ...commonStackProps,
    description: `VCM WebApp + Admin (${envLabel})`,
    contentTableName: contentDbStack.contentTableName,
    socialTableName: socialMediaStack.socialTableName,
    mediaBucketName: mediaStack.bucketName,
    mediaCloudFrontUrl: mediaStack.cloudFrontUrl,
    hostedZone: dnsStack.hostedZone,
    imageProcessorFunctionName: mediaStack.imageProcessorFunctionName,
  });

  // Ensure CloudFront/Media wait for the shared cert + SSM publish on first deploy.
  if (cloudFrontCertificateStack) {
    mediaStack.addStackDependency(cloudFrontCertificateStack);
    webappStack.addStackDependency(cloudFrontCertificateStack);
  }

  // Budget monitoring - requires email for alerts
  const budgetEmail = ENV.CDK_BUDGET_ALERT_EMAIL;

  // Mail forwarding stack — branch-scoped Lambda/EventBridge/DLQ/alarms
  new MailStack(app, mailStackName, {
    ...commonStackProps,
    description: `Inbound Mail Forwarding (${envLabel})`,
    contentTableName: contentDbStack.contentTableName,
    alertEmail: ENV.CDK_MONITORING_ALERT_EMAIL || budgetEmail,
  });
  if (deployAccountOpsStacks) {
    if (budgetEmail) {
      new BudgetStack(app, budgetStackName, {
        ...commonStackProps,
        description: `Cost Budget & Alerts (${envLabel})`,
        alertEmail: budgetEmail,
      });
    } else {
      const message = "❌ CDK_BUDGET_ALERT_EMAIL not set";
      if (isProd) {
        console.error(
          `🚨  ${message} - production deployment requires budget alerts.`,
        );
        process.exit(1);
      } else {
        console.warn(`⚠️  ${message} - skipping budget stack.`);
        console.warn(
          "    Set CDK_BUDGET_ALERT_EMAIL in .env to enable cost alerts.",
        );
      }
    }
  } else {
    console.warn(
      `⚠️  Skipping budget stack on feature branch "${branch}" — account-baseline stack, deploy from main or prod only.`,
    );
  }

  // Monitoring stack — CloudWatch alarms (production only)
  const monitoringEmail = ENV.CDK_MONITORING_ALERT_EMAIL || budgetEmail;
  if (isProd) {
    if (monitoringEmail) {
      new MonitoringStack(app, monitoringStackName, {
        ...commonStackProps,
        description: `Monitoring & Alerting (${envLabel})`,
        alertEmail: monitoringEmail,
        webappLambda: webappStack.webappLambda,
        contentTables: {
          content: contentDbStack.contentTable,
        },
        mediaBucket: mediaStack.bucket,
        mediaDistribution: mediaStack.distribution,
        websiteDistribution: webappStack.distribution,
      });
    } else {
      console.error(
        "🚨  ❌ CDK_MONITORING_ALERT_EMAIL not set - production deployment requires monitoring alerts.",
      );
      process.exit(1);
    }
  }
}
