import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { Template } from "aws-cdk-lib/assertions";
import { z } from "zod";
import { shouldDeployCloudFrontCertificateStack } from "@utils/cdk-deploy";
import { getAccountScopedStackName, getCdkNaming } from "@utils/cdk-naming";
import {
  CLOUDFRONT_CERTIFICATE_REGION,
  CLOUDFRONT_CERTIFICATE_SSM_NAME,
} from "@utils/cloudfront-certificate";
import { CloudFrontCertificateStack } from "../lib/cloudfront-certificate-stack";
import { DnsStack } from "../lib/dns-stack";
import { MediaStack } from "../lib/media-stack";
import { createTestApp } from "../lib/test-helpers";
import { WebAppStack } from "../lib/webapp-stack";

const originalDestroy = process.env.CDK_DESTROY;

beforeEach(() => {
  process.env.CDK_DESTROY = "true";
});

afterEach(() => {
  if (originalDestroy === undefined) {
    delete process.env.CDK_DESTROY;
  } else {
    process.env.CDK_DESTROY = originalDestroy;
  }
});

/**
 * Mirrors the account-scoped cert + branch-scoped consumer wiring from bin/cdk.ts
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
  const env = { account, region: "eu-central-1" };
  const stackProps = {
    environment: args.isProd ? "prod" : "dev",
    branch: args.branch,
  };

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
    env,
    hostedZoneId,
    hostedZoneName,
    regionalCertificateArn:
      "arn:aws:acm:eu-central-1:123456789012:certificate/regional",
  });

  const mediaStack = new MediaStack(app, stackName("MediaStack"), {
    env,
    stackProps,
    hostedZone: dnsStack.hostedZone,
  });
  const webappStack = new WebAppStack(app, stackName("WebAppStack"), {
    env,
    stackProps,
    contentTableName: "vcm-content-test",
    socialTableName: "vcm-social-test",
    mediaBucketName: mediaStack.bucketName,
    mediaCloudFrontUrl: mediaStack.cloudFrontUrl,
    hostedZone: dnsStack.hostedZone,
    imageProcessorFunctionName: mediaStack.imageProcessorFunctionName,
  });

  if (certStack) {
    mediaStack.addStackDependency(certStack);
    webappStack.addStackDependency(certStack);
  }

  return { app, certStack, dnsStack, mediaStack, webappStack };
}

const templateSchema = z.object({
  Parameters: z
    .record(
      z.string(),
      z.object({
        Type: z.string(),
        Default: z.string().optional(),
      }),
    )
    .optional(),
  Resources: z.record(
    z.string(),
    z.object({
      Type: z.string(),
      Properties: z.unknown().optional(),
    }),
  ),
});

const distributionSchema = z.object({
  DistributionConfig: z.object({
    ViewerCertificate: z.object({
      AcmCertificateArn: z.object({ Ref: z.string() }),
    }),
  }),
});

function expectDirectSsmCertificate(stack: MediaStack | WebAppStack) {
  const template = Template.fromStack(stack).toJSON();
  const parsed = templateSchema.parse(template);
  const parameters = Object.entries(parsed.Parameters ?? {}).filter(
    ([, parameter]) =>
      parameter.Default === "/vcmuellheim/acm/cloudfront-certificate-arn",
  );

  expect(parameters).toHaveLength(1);
  const [parameterId, parameter] = parameters[0];
  expect(parameter.Type).toBe("AWS::SSM::Parameter::Value<String>");

  const distributions = Object.values(parsed.Resources).filter(
    (resource) => resource.Type === "AWS::CloudFront::Distribution",
  );
  expect(distributions).toHaveLength(1);
  expect(
    distributionSchema.parse(distributions[0].Properties).DistributionConfig
      .ViewerCertificate.AcmCertificateArn,
  ).toEqual({ Ref: parameterId });
  expect(JSON.stringify(template)).not.toContain("Fn::ImportValue");
}

describe("bin/cdk CloudFront certificate wiring", () => {
  for (const args of [
    { isProd: false, branch: "feat-acm", isDestroy: false },
    { isProd: true, branch: "", isDestroy: false },
    { isProd: false, branch: "feat-acm", isDestroy: true },
  ]) {
    it(`resolves the certificate directly in each consumer (${args.isProd ? "prod" : "dev"}, destroy=${args.isDestroy})`, () => {
      const { certStack, dnsStack, mediaStack, webappStack } =
        wireCertAndDns(args);

      const dnsTemplate = Template.fromStack(dnsStack);
      expect(Object.keys(dnsTemplate.findOutputs("*"))).toEqual([]);
      expect(JSON.stringify(dnsTemplate.toJSON())).not.toContain(
        CLOUDFRONT_CERTIFICATE_SSM_NAME,
      );

      expectDirectSsmCertificate(mediaStack);
      expectDirectSsmCertificate(webappStack);

      if (args.isDestroy) {
        expect(certStack).toBeUndefined();
      } else {
        expect(certStack).toBeDefined();
        if (!certStack) {
          throw new Error("expected CloudFrontCertificateStack on deploy");
        }
        expect(mediaStack.dependencies).toContain(certStack);
        expect(webappStack.dependencies).toContain(certStack);
      }
    });
  }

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
    const { app, certStack } = wireCertAndDns({
      isProd: false,
      branch: "feat-acm",
      isDestroy: true,
    });

    expect(certStack).toBeUndefined();

    const assembly = app.synth();
    const stackNames = assembly.stacks.map((s) => s.stackName);
    expect(stackNames).not.toContain("CloudFrontCertificateStack-Dev");
    expect(stackNames).toContain("DnsStack-Dev-feat-acm");
    expect(stackNames).toContain("MediaStack-Dev-feat-acm");
    expect(stackNames).toContain("WebAppStack-Dev-feat-acm");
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
