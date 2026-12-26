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

  it("should create stack without any new resources", () => {
    const app = createTestApp();
    const stack = new DnsStack(app, "TestStack", testProps);

    const template = Template.fromStack(stack);

    template.resourceCountIs("AWS::Route53::HostedZone", 0);
    template.resourceCountIs("AWS::CertificateManager::Certificate", 0);
  });

  it("should import hosted zone correctly", () => {
    const app = createTestApp();
    const stack = new DnsStack(app, "TestStack", testProps);

    expect(stack.hostedZone.hostedZoneId).toBe(testProps.hostedZoneId);
    expect(stack.hostedZone.zoneName).toBe(testProps.hostedZoneName);
  });

  it("should import regional certificate correctly", () => {
    const app = createTestApp();
    const stack = new DnsStack(app, "TestStack", testProps);

    expect(stack.regionalCertificate.certificateArn).toBe(
      testProps.regionalCertificateArn,
    );
  });

  it("should not read or export the CloudFront certificate SSM parameter", () => {
    const app = createTestApp();
    const stack = new DnsStack(app, "TestStack", testProps);
    const template = Template.fromStack(stack);

    expect(JSON.stringify(template.toJSON())).not.toContain(
      CLOUDFRONT_CERTIFICATE_SSM_NAME,
    );
    expect(Object.keys(template.findOutputs("*"))).toEqual([]);
  });
});
