import { describe, expect, it } from "bun:test";
import { shouldDeployCloudFrontCertificateStack } from "@utils/cdk-deploy";
import {
  CLOUDFRONT_CERTIFICATE_ARN_SSM_NAME,
  CLOUDFRONT_CERTIFICATE_REGION,
  getCloudFrontCertificateStackName,
} from "@utils/cloudfront-certificate";
import { Stack } from "aws-cdk-lib";
import { Template } from "aws-cdk-lib/assertions";
import * as cloudfront from "aws-cdk-lib/aws-cloudfront";
import * as origins from "aws-cdk-lib/aws-cloudfront-origins";
import * as s3 from "aws-cdk-lib/aws-s3";
import { CloudFrontCertificateStack } from "./cloudfront-certificate-stack";
import { importCloudFrontCertificateFromSsm } from "./cloudfront-certificate";
import { DnsStack } from "./dns-stack";
import { createTestApp } from "./test-helpers";

/**
 * Mirrors bin/cdk.ts CloudFront certificate wiring without loading varlock:
 * account-scoped us-east-1 cert stack → app-region SSM → consumer import →
 * explicit dependency so first deploy orders correctly.
 */
describe("CloudFront certificate CDK wiring", () => {
  it("uses account-scoped stack names for prod and shared-dev", () => {
    expect(getCloudFrontCertificateStackName(true)).toBe(
      "CloudFrontCertificateStack-Prod",
    );
    expect(getCloudFrontCertificateStackName(false)).toBe(
      "CloudFrontCertificateStack-Dev",
    );
  });

  it("keeps the shared certificate stack out of destroy synths", () => {
    expect(shouldDeployCloudFrontCertificateStack({ isDestroy: true })).toBe(
      false,
    );
    expect(shouldDeployCloudFrontCertificateStack({ isDestroy: false })).toBe(
      true,
    );
  });

  it("publishes cert ARN for consumer SSM import and depends correctly", () => {
    const app = createTestApp();
    const hostedZoneId = "Z03321631DB0YW48LDV0Z";
    const hostedZoneName = "new.vcmuellheim.de";
    const appRegion = "eu-central-1";

    const certificateStack = new CloudFrontCertificateStack(
      app,
      getCloudFrontCertificateStackName(false),
      {
        env: {
          account: "123456789012",
          region: CLOUDFRONT_CERTIFICATE_REGION,
        },
        hostedZoneId,
        hostedZoneName,
        consumerRegion: appRegion,
        terminationProtection: true,
        stackProps: { environment: "dev" },
      },
    );

    new DnsStack(app, "DnsStack-Dev-feature", {
      env: {
        account: "123456789012",
        region: appRegion,
      },
      hostedZoneId,
      hostedZoneName,
      regionalCertificateArn:
        "arn:aws:acm:eu-central-1:123456789012:certificate/regional",
    });

    // Consumer stack (stands in for MediaStack / WebAppStack) imports SSM locally.
    const consumerStack = new Stack(app, "MediaStack-Dev-feature", {
      env: {
        account: "123456789012",
        region: appRegion,
      },
    });
    const certificate = importCloudFrontCertificateFromSsm(consumerStack);
    const bucket = new s3.Bucket(consumerStack, "Bucket");
    new cloudfront.Distribution(consumerStack, "Distribution", {
      defaultBehavior: {
        origin: origins.S3BucketOrigin.withOriginAccessControl(bucket),
      },
      domainNames: [`media.${hostedZoneName}`],
      certificate,
    });

    // Same ordering guarantee as bin/cdk.ts for MediaStack / WebAppStack.
    consumerStack.addStackDependency(certificateStack);

    const assembly = app.synth();
    const certArtifact = assembly.getStackArtifact(certificateStack.artifactId);
    const consumerArtifact = assembly.getStackArtifact(
      consumerStack.artifactId,
    );

    expect(certArtifact.stackName).toBe("CloudFrontCertificateStack-Dev");
    expect(consumerArtifact.dependencies.map((d) => d.id)).toContain(
      certArtifact.id,
    );

    const certTemplate = Template.fromStack(certificateStack);
    certTemplate.hasResourceProperties("AWS::CertificateManager::Certificate", {
      DomainName: hostedZoneName,
      SubjectAlternativeNames: [`*.${hostedZoneName}`],
      ValidationMethod: "DNS",
    });

    const consumerTemplate = Template.fromStack(consumerStack);
    const parameters = consumerTemplate.findParameters("*");
    const ssmParameterNames = Object.values(parameters).map(
      (parameter) => parameter.Default as string | undefined,
    );
    expect(ssmParameterNames).toContain(CLOUDFRONT_CERTIFICATE_ARN_SSM_NAME);

    const distributions = consumerTemplate.findResources(
      "AWS::CloudFront::Distribution",
    );
    const distribution = Object.values(distributions)[0] as {
      Properties: {
        DistributionConfig: {
          ViewerCertificate: { AcmCertificateArn: { Ref: string } };
        };
      };
    };
    expect(
      distribution.Properties.DistributionConfig.ViewerCertificate
        .AcmCertificateArn.Ref,
    ).toMatch(/SsmParameterValue/);
  });
});
