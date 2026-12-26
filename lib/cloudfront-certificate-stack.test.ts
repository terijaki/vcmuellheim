import { describe, expect, it } from "bun:test";
import {
  CLOUDFRONT_CERTIFICATE_ARN_SSM_NAME,
  CLOUDFRONT_CERTIFICATE_REGION,
} from "@utils/cloudfront-certificate";
import { App, Stack } from "aws-cdk-lib";
import { Template } from "aws-cdk-lib/assertions";
import { CloudFrontCertificateStack } from "./cloudfront-certificate-stack";
import { importCloudFrontCertificateFromSsm } from "./cloudfront-certificate";
import { createTestApp } from "./test-helpers";

describe("CloudFrontCertificateStack", () => {
  const baseProps = {
    hostedZoneId: "Z03321631DB0YW48LDV0Z",
    hostedZoneName: "new.vcmuellheim.de",
    consumerRegion: "eu-central-1",
    env: {
      account: "123456789012",
      region: CLOUDFRONT_CERTIFICATE_REGION,
    },
    stackProps: {
      environment: "dev",
    },
  };

  it("creates a DNS-validated apex+wildcard certificate in us-east-1", () => {
    const app = createTestApp();
    const stack = new CloudFrontCertificateStack(app, "TestStack", baseProps);
    const template = Template.fromStack(stack);

    template.resourceCountIs("AWS::CertificateManager::Certificate", 1);
    template.hasResourceProperties("AWS::CertificateManager::Certificate", {
      DomainName: "new.vcmuellheim.de",
      SubjectAlternativeNames: ["*.new.vcmuellheim.de"],
      ValidationMethod: "DNS",
      DomainValidationOptions: [
        {
          DomainName: "new.vcmuellheim.de",
          HostedZoneId: "Z03321631DB0YW48LDV0Z",
        },
      ],
    });

    template.hasResource("AWS::CertificateManager::Certificate", {
      DeletionPolicy: "Retain",
      UpdateReplacePolicy: "Retain",
    });

    expect(stack.certificate.certificateArn).toBeTruthy();
  });

  it("publishes the certificate ARN to the app-region SSM parameter", () => {
    const app = createTestApp();
    const stack = new CloudFrontCertificateStack(app, "TestStack", baseProps);
    const template = Template.fromStack(stack);
    const resources = template.findResources("Custom::AWS");
    const customResource = Object.values(resources)[0] as {
      DeletionPolicy?: string;
      UpdateReplacePolicy?: string;
      Properties: {
        Create: { "Fn::Join": [string, unknown[]] };
        Update: { "Fn::Join": [string, unknown[]] };
        Delete?: string;
      };
    };

    const createJoin = customResource.Properties.Create["Fn::Join"];
    expect(createJoin[1].join("")).toContain('"service":"SSM"');
    expect(createJoin[1].join("")).toContain('"action":"putParameter"');
    expect(createJoin[1].join("")).toContain('"region":"eu-central-1"');
    expect(createJoin[1].join("")).toContain(
      `"Name":"${CLOUDFRONT_CERTIFICATE_ARN_SSM_NAME}"`,
    );
    expect(createJoin[1].join("")).toContain('"Overwrite":true');

    // Updates republish the ARN, and removing this publisher preserves the
    // shared parameter used by consumer stacks.
    expect(customResource.Properties.Update).toEqual(
      customResource.Properties.Create,
    );
    expect(customResource.Properties.Delete).toBeUndefined();
    expect(customResource.DeletionPolicy).toBe("Retain");
    expect(customResource.UpdateReplacePolicy).toBe("Retain");
    expect(JSON.stringify(template.toJSON())).not.toContain(
      "ssm:DeleteParameter",
    );
  });

  it("uses prod apex and wildcard domains", () => {
    const app = createTestApp();
    const stack = new CloudFrontCertificateStack(app, "TestStack", {
      ...baseProps,
      hostedZoneId: "Z07941341PJZD0BLY5RYX",
      hostedZoneName: "vcmuellheim.de",
      stackProps: { environment: "prod" },
    });
    const template = Template.fromStack(stack);

    template.hasResourceProperties("AWS::CertificateManager::Certificate", {
      DomainName: "vcmuellheim.de",
      SubjectAlternativeNames: ["*.vcmuellheim.de"],
    });
  });

  it("rejects stacks that are not in us-east-1", () => {
    const app = new App({ context: { "aws:cdk:bundling-stacks": [] } });

    expect(
      () =>
        new CloudFrontCertificateStack(app, "BadRegion", {
          ...baseProps,
          env: {
            account: "123456789012",
            region: "eu-central-1",
          },
        }),
    ).toThrow(/must be deployed in us-east-1/);
  });
});

describe("importCloudFrontCertificateFromSsm", () => {
  it("resolves the certificate ARN from the account-scoped SSM parameter", () => {
    const app = createTestApp();
    const stack = new Stack(app, "Consumer", {
      env: { account: "123456789012", region: "eu-central-1" },
    });

    const certificate = importCloudFrontCertificateFromSsm(stack);
    const resolved = stack.resolve(certificate.certificateArn);
    const template = Template.fromStack(stack);
    const parameters = template.findParameters("*");

    expect(JSON.stringify(resolved)).toContain("SsmParameterValue");
    expect(
      Object.values(parameters).map(
        (parameter) => parameter.Default as string | undefined,
      ),
    ).toContain(CLOUDFRONT_CERTIFICATE_ARN_SSM_NAME);
  });
});
