import { describe, expect, it } from "bun:test";
import { Template } from "aws-cdk-lib/assertions";
import { CLOUDFRONT_CERTIFICATE_SSM_NAME } from "@utils/cloudfront-certificate";
import { DnsStack } from "./dns-stack";
import { createTestApp } from "./test-helpers";

describe("DnsStack", () => {
  const testProps = {
    hostedZoneId: "Z1234567890ABC",
    hostedZoneName: "new.vcmuellheim.de",
    regionalCertificateArn:
      "arn:aws:acm:eu-central-1:123456789012:certificate/test-cert-id",
  };

  it("should create stack without any new resources when ARN override is provided", () => {
    const app = createTestApp();
    const stack = new DnsStack(app, "TestStack", {
      ...testProps,
      cloudFrontCertificateArn:
        "arn:aws:acm:us-east-1:123456789012:certificate/cloudfront-cert-id",
    });

    const template = Template.fromStack(stack);

    // DNS stack only imports existing resources, creates no new ones
    template.resourceCountIs("AWS::Route53::HostedZone", 0);
    template.resourceCountIs("AWS::CertificateManager::Certificate", 0);
  });

  it("should import hosted zone correctly", () => {
    const app = createTestApp();
    const stack = new DnsStack(app, "TestStack", {
      ...testProps,
      cloudFrontCertificateArn:
        "arn:aws:acm:us-east-1:123456789012:certificate/cloudfront-cert-id",
    });

    const hostedZone = stack.hostedZone;

    if (hostedZone.hostedZoneId !== "Z1234567890ABC") {
      throw new Error(
        `Expected hosted zone ID Z1234567890ABC, got ${hostedZone.hostedZoneId}`,
      );
    }

    if (hostedZone.zoneName !== "new.vcmuellheim.de") {
      throw new Error(
        `Expected zone name new.vcmuellheim.de, got ${hostedZone.zoneName}`,
      );
    }
  });

  it("should import regional certificate correctly", () => {
    const app = createTestApp();
    const stack = new DnsStack(app, "TestStack", {
      ...testProps,
      cloudFrontCertificateArn:
        "arn:aws:acm:us-east-1:123456789012:certificate/cloudfront-cert-id",
    });

    const certificate = stack.regionalCertificate;

    if (certificate.certificateArn !== testProps.regionalCertificateArn) {
      throw new Error(
        `Expected certificate ARN ${testProps.regionalCertificateArn}, got ${certificate.certificateArn}`,
      );
    }
  });

  it("should import CloudFront certificate from an explicit ARN override", () => {
    const app = createTestApp();
    const cloudFrontCertArn =
      "arn:aws:acm:us-east-1:123456789012:certificate/cloudfront-cert-id";
    const stack = new DnsStack(app, "TestStack", {
      ...testProps,
      cloudFrontCertificateArn: cloudFrontCertArn,
    });

    const cloudFrontCertificate = stack.cloudFrontCertificate;

    if (cloudFrontCertificate.certificateArn !== cloudFrontCertArn) {
      throw new Error(
        `Expected CloudFront certificate ARN ${cloudFrontCertArn}, got ${cloudFrontCertificate.certificateArn}`,
      );
    }
  });

  it("should resolve CloudFront certificate ARN from SSM when no override is provided", () => {
    const app = createTestApp();
    const stack = new DnsStack(app, "TestStack", testProps);
    const template = Template.fromStack(stack);

    // Dynamic SSM reference — no Certificate resource is created
    template.resourceCountIs("AWS::CertificateManager::Certificate", 0);

    // valueForStringParameter creates a CFN parameter typed as AWS::SSM::Parameter::Value<String>
    const parameters = template.toJSON().Parameters ?? {};
    const ssmParams = Object.values(parameters).filter(
      (param): param is { Type: string; Default: string } =>
        typeof param === "object" &&
        param !== null &&
        "Type" in param &&
        "Default" in param,
    );
    expect(
      ssmParams.some(
        (param) =>
          param.Type === "AWS::SSM::Parameter::Value<String>" &&
          param.Default === CLOUDFRONT_CERTIFICATE_SSM_NAME,
      ),
    ).toBe(true);
  });

  it("should create no stack outputs", () => {
    const app = createTestApp();
    const stack = new DnsStack(app, "TestStack", {
      ...testProps,
      cloudFrontCertificateArn:
        "arn:aws:acm:us-east-1:123456789012:certificate/cloudfront-cert-id",
    });

    const template = Template.fromStack(stack);

    const outputs = template.findOutputs("*");
    const outputKeys = Object.keys(outputs);

    if (outputKeys.length !== 0) {
      throw new Error(`Expected no outputs, got: ${outputKeys.join(", ")}`);
    }
  });
});
