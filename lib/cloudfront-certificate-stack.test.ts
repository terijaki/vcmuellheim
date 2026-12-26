import { describe, expect, it } from "bun:test";
import { Match, Template } from "aws-cdk-lib/assertions";
import {
  APP_HOME_REGION,
  CLOUDFRONT_CERTIFICATE_REGION,
  CLOUDFRONT_CERTIFICATE_SSM_NAME,
} from "@utils/cloudfront-certificate";
import { CloudFrontCertificateStack } from "./cloudfront-certificate-stack";
import { createTestApp } from "./test-helpers";

describe("CloudFrontCertificateStack", () => {
  const testProps = {
    hostedZoneId: "Z1234567890ABC",
    hostedZoneName: "new.vcmuellheim.de",
    env: {
      account: "123456789012",
      region: CLOUDFRONT_CERTIFICATE_REGION,
    },
    stackProps: {
      environment: "dev",
    },
  };

  it("creates a DNS-validated apex + wildcard certificate in us-east-1", () => {
    const app = createTestApp();
    const stack = new CloudFrontCertificateStack(
      app,
      "TestCertStack",
      testProps,
    );

    expect(stack.region).toBe("us-east-1");

    const template = Template.fromStack(stack);

    template.resourceCountIs("AWS::CertificateManager::Certificate", 1);
    template.hasResourceProperties("AWS::CertificateManager::Certificate", {
      DomainName: "new.vcmuellheim.de",
      SubjectAlternativeNames: ["*.new.vcmuellheim.de"],
      ValidationMethod: "DNS",
      DomainValidationOptions: [
        {
          DomainName: "new.vcmuellheim.de",
          HostedZoneId: "Z1234567890ABC",
        },
      ],
    });
  });

  it("retains the certificate on stack deletion", () => {
    const app = createTestApp();
    const stack = new CloudFrontCertificateStack(
      app,
      "TestCertStack",
      testProps,
    );
    const template = Template.fromStack(stack);

    template.hasResource("AWS::CertificateManager::Certificate", {
      DeletionPolicy: "Retain",
      UpdateReplacePolicy: "Retain",
    });
  });

  it("publishes the certificate ARN to SSM in us-east-1", () => {
    const app = createTestApp();
    const stack = new CloudFrontCertificateStack(
      app,
      "TestCertStack",
      testProps,
    );
    const template = Template.fromStack(stack);

    template.hasResourceProperties("AWS::SSM::Parameter", {
      Name: CLOUDFRONT_CERTIFICATE_SSM_NAME,
      Type: "String",
    });
  });

  it(`mirrors the certificate ARN into ${APP_HOME_REGION} via a custom resource`, () => {
    const app = createTestApp();
    const stack = new CloudFrontCertificateStack(
      app,
      "TestCertStack",
      testProps,
    );
    const template = Template.fromStack(stack);

    // Create/Update embed the cert ARN Token as Fn::Join; Delete is plain JSON.
    template.hasResourceProperties("Custom::AWS", {
      Create: Match.anyValue(),
      Update: Match.anyValue(),
      Delete: Match.serializedJson(
        Match.objectLike({
          service: "SSM",
          action: "deleteParameter",
          region: APP_HOME_REGION,
          parameters: {
            Name: CLOUDFRONT_CERTIFICATE_SSM_NAME,
          },
        }),
      ),
    });

    const customResources = template.findResources("Custom::AWS");
    const createPayload = JSON.stringify(
      Object.values(customResources)[0]?.Properties?.Create,
    );
    expect(createPayload).toContain("putParameter");
    expect(createPayload).toContain(APP_HOME_REGION);
    expect(createPayload).toContain(CLOUDFRONT_CERTIFICATE_SSM_NAME);
  });

  it("imports the hosted zone by ID without creating a new zone", () => {
    const app = createTestApp();
    const stack = new CloudFrontCertificateStack(
      app,
      "TestCertStack",
      testProps,
    );
    const template = Template.fromStack(stack);

    template.resourceCountIs("AWS::Route53::HostedZone", 0);
  });
});
