/**
 * CDK Stack for Media Storage (S3) and CloudFront Distribution
 */

import * as cdk from "aws-cdk-lib";
import type * as acm from "aws-cdk-lib/aws-certificatemanager";
import * as cloudfront from "aws-cdk-lib/aws-cloudfront";
import * as origins from "aws-cdk-lib/aws-cloudfront-origins";
import * as route53 from "aws-cdk-lib/aws-route53";
import * as route53Targets from "aws-cdk-lib/aws-route53-targets";
import * as s3 from "aws-cdk-lib/aws-s3";
import type { Construct } from "constructs";
import { Club } from "@/project.config";
import { importCloudFrontCertificateFromSsm } from "./cloudfront-certificate";
import { VcmBunFunction } from "./construct/vcm-bun-function";
import { buildLambdaFunctionName } from "@utils/lambda-names";

/**
 * Compute the canonical media S3 bucket name for a given environment and branch.
 * Single source of truth shared by MediaStack and any consuming stack that needs the
 * bucket name as a plain string (no CloudFormation cross-stack reference).
 */
export function computeMediaBucketName(
  environment: string,
  branch: string,
): string {
  const branchSuffix = branch ? `-${branch}` : "";
  return `${Club.slug}-media-${environment}${branchSuffix}`;
}

export interface MediaStackProps extends cdk.StackProps {
  stackProps?: {
    environment?: string;
    branch?: string;
  };
  hostedZone?: route53.IHostedZone;
  cloudFrontCertificate?: acm.ICertificate; // Must be from us-east-1
}

export class MediaStack extends cdk.Stack {
  public readonly bucket: s3.Bucket;
  public readonly distribution: cloudfront.Distribution;
  public readonly cloudFrontUrl: string;
  /** Stable plain-string bucket name — safe to pass cross-stack without creating CloudFormation exports. */
  public readonly bucketName: string;
  public readonly imageProcessorFunctionName: string;

  constructor(scope: Construct, id: string, props?: MediaStackProps) {
    super(scope, id, props);

    const environment = props?.stackProps?.environment || "dev";
    const branch = props?.stackProps?.branch || "";
    const branchSuffix = branch ? `-${branch}` : "";
    const isProd = environment === "prod";
    const envPrefix = isProd ? "" : `${environment}${branchSuffix}-`;
    const baseDomain = isProd ? Club.domain : `new.${Club.domain}`;
    const mediaDomain = `${envPrefix}media.${baseDomain}`;

    // S3 Bucket for media storage
    this.bucketName = computeMediaBucketName(environment, branch);
    this.bucket = new s3.Bucket(this, "MediaBucket", {
      bucketName: this.bucketName,
      encryption: s3.BucketEncryption.S3_MANAGED,
      cors: [
        {
          allowedMethods: [
            s3.HttpMethods.GET,
            s3.HttpMethods.PUT,
            s3.HttpMethods.POST,
          ],
          allowedOrigins: ["*"], // For presigned upload URLs
          allowedHeaders: ["*"],
          maxAge: 3000,
        },
      ],
      lifecycleRules: [
        {
          abortIncompleteMultipartUploadAfter: cdk.Duration.days(7),
        },
      ],
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      removalPolicy: isProd
        ? cdk.RemovalPolicy.RETAIN
        : cdk.RemovalPolicy.DESTROY,
      autoDeleteObjects: !isProd, // Auto-delete objects on stack deletion in dev
    });

    // CloudFront Distribution with OAC for public read access.
    // Managed policies stay inside the account cache-policy quota. A custom
    // dev policy would be one more per feature branch.
    const cachePolicy = cloudfront.CachePolicy.CACHING_OPTIMIZED;

    // Prefer an explicit cert (tests); otherwise import the account-scoped
    // CloudFront cert from app-region SSM when a custom domain is used.
    const cloudFrontCertificate =
      props?.cloudFrontCertificate ??
      (props?.hostedZone
        ? importCloudFrontCertificateFromSsm(this)
        : undefined);

    this.distribution = new cloudfront.Distribution(this, "MediaDistribution", {
      defaultBehavior: {
        origin: origins.S3BucketOrigin.withOriginAccessControl(this.bucket),
        viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
        allowedMethods: cloudfront.AllowedMethods.ALLOW_GET_HEAD_OPTIONS,
        cachedMethods: cloudfront.CachedMethods.CACHE_GET_HEAD_OPTIONS,
        cachePolicy,
        compress: true,
      },
      priceClass: cloudfront.PriceClass.PRICE_CLASS_100, // Use only North America and Europe
      comment: isProd
        ? "VCM Media Distribution (Prod)"
        : "VCM Media Distribution (Dev)",
      ...(cloudFrontCertificate && props?.hostedZone
        ? {
            domainNames: [mediaDomain],
            certificate: cloudFrontCertificate,
          }
        : {}),
    });

    // Create A record for media subdomain if hosted zone provided
    if (props?.hostedZone && cloudFrontCertificate) {
      new route53.ARecord(this, "MediaARecord", {
        zone: props.hostedZone,
        recordName: mediaDomain,
        target: route53.RecordTarget.fromAlias(
          new route53Targets.CloudFrontTarget(this.distribution),
        ),
      });

      this.cloudFrontUrl = `https://${mediaDomain}`;
    } else {
      this.cloudFrontUrl = `https://${this.distribution.distributionDomainName}`;
    }

    // === Image Processing Lambda (Bun.Image on custom runtime) ===
    const imageProcessorFunction = new VcmBunFunction(
      this,
      "BunImageProcessor",
      {
        namespace: "media",
        name: "bun-image-processor",
        entry: "lambda/content/image-processor.ts",
        timeout: cdk.Duration.minutes(5),
        environment: {
          CDK_ENVIRONMENT: environment,
        },
      },
    ).lambdaFunction;

    // Grant Lambda permission to read/write to S3 bucket
    this.bucket.grantRead(imageProcessorFunction);
    this.bucket.grantWrite(imageProcessorFunction);

    this.imageProcessorFunctionName = buildLambdaFunctionName(
      "bun-image-processor",
    );
  }
}
