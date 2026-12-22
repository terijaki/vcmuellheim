import {
  existsSync,
  mkdirSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { Match, Template } from "aws-cdk-lib/assertions";
import * as acm from "aws-cdk-lib/aws-certificatemanager";
import * as route53 from "aws-cdk-lib/aws-route53";
import { afterEach, beforeEach, describe, expect, it, vi } from "bun:test";
import { CONTENT_TABLE_ENV_VAR, SOCIAL_TABLE_ENV_VAR } from "./db/env";
import { createTestApp } from "./test-helpers";

const { buildMock } = vi.hoisted(() => ({
  buildMock: vi.fn(() => Buffer.from("")),
}));
const testEnv = {
  account: "123456789012",
  region: "eu-central-1",
};
let cleanupOutputFixtures = () => {};

vi.mock("node:child_process", async () => {
  const actual =
    await vi.importActual<typeof import("node:child_process")>(
      "node:child_process",
    );
  return {
    ...actual,
    execFileSync: buildMock,
  };
});

const { WebAppStack } = await import("./webapp-stack");

function ensureNitroOutputFixtures() {
  const serverDir = join("app", ".output", "server");
  const publicDir = join("app", ".output", "public");
  const serverEntryFile = join(serverDir, "index.mjs");
  const publicMarkerFile = join(publicDir, ".test-placeholder");

  const createdPaths: string[] = [];

  if (!existsSync(serverDir)) {
    mkdirSync(serverDir, { recursive: true });
    createdPaths.push(serverDir);
  }

  if (!existsSync(publicDir)) {
    mkdirSync(publicDir, { recursive: true });
    createdPaths.push(publicDir);
  }

  if (!existsSync(serverEntryFile)) {
    writeFileSync(
      serverEntryFile,
      'export const handler = () => ({ statusCode: 200, body: "ok" });\n',
    );
    createdPaths.push(serverEntryFile);
  }

  if (!existsSync(publicMarkerFile)) {
    writeFileSync(publicMarkerFile, "fixture\n");
    createdPaths.push(publicMarkerFile);
  }

  return () => {
    for (const path of [...createdPaths].reverse()) {
      rmSync(path, { recursive: true, force: true });
    }
  };
}

function createDependencies() {
  return {
    contentTableName: "vcm-content-dev",
    socialTableName: "vcm-social-dev",
    mediaBucketName: "vcmuellheim-media-dev",
  };
}

describe("WebAppStack", () => {
  beforeEach(() => {
    buildMock.mockClear();
    cleanupOutputFixtures = ensureNitroOutputFixtures();
    process.env.BETTER_AUTH_SECRET = "test-auth-secret";
    delete process.env.CDK_DESTROY;
  });

  afterEach(() => {
    cleanupOutputFixtures();
    cleanupOutputFixtures = () => {};
  });

  it("builds the webapp once and creates the core dev resources", () => {
    const app = createTestApp();
    const dependencies = createDependencies();

    const stack = new WebAppStack(app, "TestStack", {
      env: testEnv,
      stackProps: {
        environment: "dev",
        branch: "",
      },
      ...dependencies,
    });

    const template = Template.fromStack(stack);

    expect(buildMock).toHaveBeenCalledTimes(2);
    expect(buildMock).toHaveBeenNthCalledWith(
      1,
      "bun",
      ["run", "build"],
      expect.objectContaining({
        cwd: process.cwd(),
        stdio: "inherit",
      }),
    );
    expect(buildMock).toHaveBeenNthCalledWith(
      2,
      "bun",
      ["./scripts/verify-webapp-lambda-output.ts"],
      expect.objectContaining({
        cwd: process.cwd(),
        stdio: "inherit",
      }),
    );

    template.hasResourceProperties("AWS::Lambda::Function", {
      FunctionName: "vcm-webapp-dev",
    });
    template.resourceCountIs("AWS::Lambda::Url", 1);
    template.resourceCountIs("AWS::CloudFront::Distribution", 1);
    template.resourceCountIs("AWS::CloudFront::OriginAccessControl", 1);
    template.resourceCountIs("AWS::CloudFront::CachePolicy", 0);
    template.resourceCountIs("AWS::S3::Bucket", 1);
  });

  it("configures Lambda environment and CloudFront behaviors for the dev stack", () => {
    const app = createTestApp();
    const dependencies = createDependencies();

    const stack = new WebAppStack(app, "TestStack", {
      env: testEnv,
      stackProps: {
        environment: "dev",
        branch: "",
      },
      mediaCloudFrontUrl: "https://media.example.com",
      ...dependencies,
    });

    const template = Template.fromStack(stack);

    template.hasResourceProperties("AWS::Lambda::Function", {
      FunctionName: "vcm-webapp-dev",
      Timeout: 60,
      MemorySize: 1024,
      Environment: {
        Variables: {
          [CONTENT_TABLE_ENV_VAR]: Match.anyValue(),
          [SOCIAL_TABLE_ENV_VAR]: Match.anyValue(),
          APP_BASE_URL: "https://dev.new.vcmuellheim.de",
          BETTER_AUTH_SECRET: "test-auth-secret",
          CDK_ENVIRONMENT: "dev",
          MEDIA_CLOUDFRONT_URL: "https://media.example.com",

          MEDIA_BUCKET_NAME: Match.anyValue(),
          NODE_ENV: "production",
          SAMS_TABLE_NAME: Match.anyValue(),
        },
      },
    });

    template.hasResourceProperties("AWS::Lambda::Url", {
      InvokeMode: "RESPONSE_STREAM",
    });

    template.resourceCountIs("AWS::CloudFront::CachePolicy", 0);

    template.hasResourceProperties("AWS::CloudFront::Distribution", {
      DistributionConfig: {
        DefaultCacheBehavior: {
          AllowedMethods: [
            "GET",
            "HEAD",
            "OPTIONS",
            "PUT",
            "PATCH",
            "POST",
            "DELETE",
          ],
          Compress: true,
          ViewerProtocolPolicy: "redirect-to-https",
        },
        CacheBehaviors: Match.arrayWith([
          Match.objectLike({ PathPattern: "/assets/*" }),
          Match.objectLike({ PathPattern: "/_build/*" }),
          Match.objectLike({ PathPattern: "/api/admin/*" }),
          Match.objectLike({ PathPattern: "/api/dev/seed" }),
          Match.objectLike({ PathPattern: "/api/sams/logos" }),
          Match.objectLike({ PathPattern: "/api/sams/team-logos" }),
          Match.objectLike({ PathPattern: "/docs/*" }),
          Match.objectLike({ PathPattern: "/fixture-seed/*" }),
        ]),
        PriceClass: "PriceClass_100",
      },
    });

    template.resourceCountIs("AWS::CloudFront::Function", 0);

    template.hasOutput("WebAppUrl", {
      Export: {
        Name: "vcm-webapp-url-dev",
      },
    });
  });

  it("passes BRANCH_NAME to the webapp Lambda for branch deployments", () => {
    const app = createTestApp();
    const dependencies = createDependencies();

    const stack = new WebAppStack(app, "TestStack", {
      env: testEnv,
      stackProps: {
        environment: "dev",
        branch: "cool-feature",
      },
      ...dependencies,
    });

    const template = Template.fromStack(stack);

    template.hasResourceProperties("AWS::Lambda::Function", {
      FunctionName: "vcm-webapp-dev-cool-feature",
      Environment: {
        Variables: Match.objectLike({
          APP_BASE_URL: "https://dev-cool-feature.new.vcmuellheim.de",
          BRANCH_NAME: "cool-feature",
          CDK_ENVIRONMENT: "dev",
        }),
      },
    });
  });

  it("configures image processor invoke permissions when function name is provided", () => {
    const app = createTestApp();
    const dependencies = createDependencies();

    const stack = new WebAppStack(app, "TestStack", {
      env: testEnv,
      stackProps: {
        environment: "dev",
        branch: "",
      },
      imageProcessorFunctionName: "vcm-bun-image-processor-dev",
      ...dependencies,
    });

    const template = Template.fromStack(stack);

    template.hasResourceProperties("AWS::Lambda::Function", {
      FunctionName: "vcm-webapp-dev",
      Environment: {
        Variables: Match.objectLike({
          IMAGE_PROCESSOR_FUNCTION_NAME: "vcm-bun-image-processor-dev",
        }),
      },
    });

    template.hasResourceProperties("AWS::IAM::Policy", {
      PolicyDocument: {
        Statement: Match.arrayWith([
          Match.objectLike({
            Action: "lambda:InvokeFunction",
            Resource: Match.arrayWith([
              Match.objectLike({
                "Fn::Join": Match.arrayWith([
                  Match.arrayWith([
                    Match.stringLikeRegexp("vcm-bun-image-processor-dev"),
                  ]),
                ]),
              }),
            ]),
          }),
        ]),
      },
    });
  });

  it("maps all public folders to CloudFront S3 behaviors", () => {
    const app = createTestApp();
    const dependencies = createDependencies();

    const stack = new WebAppStack(app, "TestStack", {
      env: testEnv,
      stackProps: {
        environment: "dev",
        branch: "",
      },
      ...dependencies,
    });

    const template = Template.fromStack(stack);
    const publicFolders = readdirSync("app/public", {
      withFileTypes: true,
    })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name);

    const missingFolders: string[] = [];

    for (const folder of publicFolders) {
      try {
        template.hasResourceProperties("AWS::CloudFront::Distribution", {
          DistributionConfig: {
            CacheBehaviors: Match.arrayWith([
              Match.objectLike({ PathPattern: `/${folder}/*` }),
            ]),
          },
        });
      } catch {
        missingFolders.push(folder);
      }
    }

    expect(missingFolders).toEqual([]);
  });

  it("synthesizes without build output when CDK_DESTROY=true", () => {
    // Ensure no fixtures exist for this test
    cleanupOutputFixtures();
    cleanupOutputFixtures = () => {};
    process.env.CDK_DESTROY = "true";

    const app = createTestApp();
    const dependencies = createDependencies();

    expect(() => {
      new WebAppStack(app, "TestStack", {
        env: testEnv,
        stackProps: {
          environment: "dev",
          branch: "test-branch",
        },
        ...dependencies,
      });
    }).not.toThrow();

    expect(buildMock).not.toHaveBeenCalled();
  });

  it("configures apex and www aliases for prod custom domains", () => {
    const app = createTestApp();
    const dependencies = createDependencies();

    const stack = new WebAppStack(app, "TestStack", {
      env: testEnv,
      stackProps: {
        environment: "prod",
        branch: "",
      },
      hostedZone: route53.HostedZone.fromHostedZoneAttributes(
        app,
        "HostedZone",
        {
          hostedZoneId: "Z1111111111111",
          zoneName: "vcmuellheim.de",
        },
      ),
      cloudFrontCertificate: acm.Certificate.fromCertificateArn(
        app,
        "CloudFrontCertificate",
        "arn:aws:acm:us-east-1:123456789012:certificate/test-cert",
      ),
      ...dependencies,
    });

    const template = Template.fromStack(stack);

    template.resourceCountIs("AWS::CloudFront::CachePolicy", 4);
    template.hasResourceProperties("AWS::CloudFront::CachePolicy", {
      CachePolicyConfig: {
        Comment:
          "Honor origin Cache-Control for public HTML; default TTL 0 so API stays uncached",
        DefaultTTL: 0,
        MinTTL: 0,
        MaxTTL: 86400,
      },
    });
    template.hasResourceProperties("AWS::CloudFront::CachePolicy", {
      CachePolicyConfig: {
        Comment: "Cache /api/sams/logos per clubUuid query string",
        ParametersInCacheKeyAndForwardedToOrigin: {
          QueryStringsConfig: {
            QueryStringBehavior: "whitelist",
            QueryStrings: ["clubUuid"],
          },
        },
      },
    });
    template.hasResourceProperties("AWS::CloudFront::CachePolicy", {
      CachePolicyConfig: {
        Comment: "Cache /api/sams/team-logos per teamUuid query string",
        ParametersInCacheKeyAndForwardedToOrigin: {
          QueryStringsConfig: {
            QueryStringBehavior: "whitelist",
            QueryStrings: ["teamUuid"],
          },
        },
      },
    });

    template.hasResourceProperties("AWS::CloudFront::Distribution", {
      DistributionConfig: {
        Aliases: Match.arrayWith(["vcmuellheim.de", "www.vcmuellheim.de"]),
        DefaultCacheBehavior: Match.objectLike({
          FunctionAssociations: Match.arrayWith([
            Match.objectLike({
              EventType: "viewer-request",
            }),
          ]),
        }),
        CacheBehaviors: Match.arrayWith([
          Match.objectLike({
            PathPattern: "/api/admin/*",
            AllowedMethods: [
              "GET",
              "HEAD",
              "OPTIONS",
              "PUT",
              "PATCH",
              "POST",
              "DELETE",
            ],
            FunctionAssociations: Match.arrayWith([
              Match.objectLike({
                EventType: "viewer-request",
              }),
            ]),
          }),
          Match.objectLike({
            PathPattern: "/api/dev/seed",
            AllowedMethods: [
              "GET",
              "HEAD",
              "OPTIONS",
              "PUT",
              "PATCH",
              "POST",
              "DELETE",
            ],
            FunctionAssociations: Match.arrayWith([
              Match.objectLike({
                EventType: "viewer-request",
              }),
            ]),
          }),
        ]),
      },
    });

    template.hasResourceProperties("AWS::CloudFront::Distribution", {
      DistributionConfig: {
        CacheBehaviors: Match.arrayWith([
          Match.objectLike({
            PathPattern: "/assets/*",
            FunctionAssociations: Match.arrayWith([
              Match.objectLike({
                EventType: "viewer-request",
              }),
            ]),
          }),
        ]),
      },
    });

    template.hasResourceProperties("AWS::CloudFront::Function", {
      Name: "vcm-webapp-viewer-request-prod",
      FunctionCode: Match.stringLikeRegexp("statusCode: 301"),
    });
    template.hasResourceProperties("AWS::CloudFront::Function", {
      Name: "vcm-webapp-viewer-request-prod",
      FunctionCode: Match.stringLikeRegexp("www\\.vcmuellheim\\.de"),
    });
    template.hasResourceProperties("AWS::CloudFront::Function", {
      Name: "vcm-webapp-viewer-request-prod",
      FunctionCode: Match.stringLikeRegexp("statusCode: 404"),
    });
    template.resourceCountIs("AWS::CloudFront::Function", 1);

    template.resourceCountIs("AWS::Route53::RecordSet", 2);

    template.hasResourceProperties("AWS::Route53::RecordSet", {
      Name: "vcmuellheim.de.",
      Type: "A",
    });

    template.hasResourceProperties("AWS::Route53::RecordSet", {
      Name: "www.vcmuellheim.de.",
      Type: "A",
    });
  });
});
