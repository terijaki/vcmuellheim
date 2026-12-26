import { describe, expect, it } from "bun:test";
import { Template } from "aws-cdk-lib/assertions";
import { shouldDeployCloudFrontCertificateStack } from "@utils/cdk-deploy";
import { getAccountScopedStackName, getCdkNaming } from "@utils/cdk-naming";
import {
  CLOUDFRONT_CERTIFICATE_REGION,
  CLOUDFRONT_CERTIFICATE_SSM_NAME,
} from "@utils/cloudfront-certificate";
import { CloudFrontCertificateStack } from "../lib/cloudfront-certificate-stack";
import { DnsStack } from "../lib/dns-stack";
import { createTestApp } from "../lib/test-helpers";

/**
 * Mirrors the account-scoped cert + branch-scoped DNS wiring from bin/cdk.ts
 * without loading Varlock / the full app entrypoint.
 */
function wireCertAndDns(args: {
  isProd: boolean;
  branch: string;
  isDestroy: boolean;
}) {
  const app = createTestApp();
  const account = "123456789012";
  const hostedZoneId = "Z1234567890ABC";
  const hostedZoneName = args.isProd ? "vcmuellheim.de" : "new.vcmuellheim.de";
  const { stackName } = getCdkNaming(args.isProd, args.branch);

  let certStack: CloudFrontCertificateStack | undefined;
  if (shouldDeployCloudFrontCertificateStack({ isDestroy: args.isDestroy })) {
    certStack = new CloudFrontCertificateStack(
      app,
      getAccountScopedStackName("CloudFrontCertificateStack", args.isProd),
      {
        env: { account, region: CLOUDFRONT_CERTIFICATE_REGION },
        hostedZoneId,
        hostedZoneName,
        terminationProtection: true,
      },
    );
  }

  const dnsStack = new DnsStack(app, stackName("DnsStack"), {
    env: { account, region: "eu-central-1" },
    hostedZoneId,
    hostedZoneName,
    regionalCertificateArn:
      "arn:aws:acm:eu-central-1:123456789012:certificate/regional",
  });
  if (certStack) {
    dnsStack.node.addDependency(certStack);
  }

  return { app, certStack, dnsStack };
}

describe("bin/cdk CloudFront certificate wiring", () => {
  it("includes an account-scoped us-east-1 cert stack on deploy for feature branches", () => {
    const { app, certStack, dnsStack } = wireCertAndDns({
      isProd: false,
      branch: "feat-acm",
      isDestroy: false,
    });

    expect(certStack).toBeDefined();
    if (!certStack) {
      throw new Error("expected CloudFrontCertificateStack on deploy");
    }
    expect(certStack.stackName).toBe("CloudFrontCertificateStack-Dev");
    expect(certStack.region).toBe("us-east-1");
    expect(certStack.terminationProtection).toBe(true);
    expect(dnsStack.stackName).toBe("DnsStack-Dev-feat-acm");
    expect(dnsStack.node.dependencies).toContain(certStack);

    const assembly = app.synth();
    const stackNames = assembly.stacks.map((s) => s.stackName);
    expect(stackNames).toContain("CloudFrontCertificateStack-Dev");
    expect(stackNames).toContain("DnsStack-Dev-feat-acm");
  });

  it("includes CloudFrontCertificateStack-Prod on prod deploy", () => {
    const { certStack } = wireCertAndDns({
      isProd: true,
      branch: "",
      isDestroy: false,
    });

    expect(certStack?.stackName).toBe("CloudFrontCertificateStack-Prod");
  });

  it("omits the certificate stack on destroy so branch cleanup cannot tear it down", () => {
    const { app, certStack, dnsStack } = wireCertAndDns({
      isProd: false,
      branch: "feat-acm",
      isDestroy: true,
    });

    expect(certStack).toBeUndefined();

    const dnsTemplate = Template.fromStack(dnsStack);
    const parameters = dnsTemplate.toJSON().Parameters ?? {};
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

    const assembly = app.synth();
    const stackNames = assembly.stacks.map((s) => s.stackName);
    expect(stackNames).not.toContain("CloudFrontCertificateStack-Dev");
    expect(stackNames).toContain("DnsStack-Dev-feat-acm");
  });

  it("keeps the certificate stack name free of any branch suffix", () => {
    for (const branch of ["", "feat-a", "feat-b"]) {
      expect(
        getAccountScopedStackName("CloudFrontCertificateStack", false),
      ).toBe("CloudFrontCertificateStack-Dev");
      expect(getCdkNaming(false, branch).stackName("DnsStack")).toMatch(
        /^DnsStack-Dev-/,
      );
    }
  });
});
