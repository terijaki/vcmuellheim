import { describe, expect, it } from "bun:test";
import { Template } from "aws-cdk-lib/assertions";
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

    // DNS stack only imports existing resources, creates no new ones
    template.resourceCountIs("AWS::Route53::HostedZone", 0);
    template.resourceCountIs("AWS::CertificateManager::Certificate", 0);
  });

  it("should import hosted zone correctly", () => {
    const app = createTestApp();
    const stack = new DnsStack(app, "TestStack", testProps);

    expect(stack.hostedZone.hostedZoneId).toBe("Z1234567890ABC");
    expect(stack.hostedZone.zoneName).toBe("new.vcmuellheim.de");
  });

  it("should import regional certificate correctly", () => {
    const app = createTestApp();
    const stack = new DnsStack(app, "TestStack", testProps);

    expect(stack.regionalCertificate.certificateArn).toBe(
      testProps.regionalCertificateArn,
    );
  });

  it("should create no stack outputs", () => {
    const app = createTestApp();
    const stack = new DnsStack(app, "TestStack", testProps);

    const template = Template.fromStack(stack);
    const outputKeys = Object.keys(template.findOutputs("*"));

    expect(outputKeys).toEqual([]);
  });
});
