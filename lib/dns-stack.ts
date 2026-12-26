import { CLOUDFRONT_CERTIFICATE_SSM_NAME } from "@utils/cloudfront-certificate";
import * as cdk from "aws-cdk-lib";
import * as acm from "aws-cdk-lib/aws-certificatemanager";
import * as route53 from "aws-cdk-lib/aws-route53";
import * as ssm from "aws-cdk-lib/aws-ssm";
import type { Construct } from "constructs";

export interface DnsStackProps extends cdk.StackProps {
  // Manually created resources in AWS Console
  hostedZoneId: string;
  hostedZoneName: string;
  regionalCertificateArn: string; // Certificate in eu-central-1 for API Gateway
  /**
   * Optional override for unit tests. Production always resolves the
   * account-scoped CloudFront certificate ARN from SSM
   * (`CLOUDFRONT_CERTIFICATE_SSM_NAME` in the app home region).
   */
  cloudFrontCertificateArn?: string;
}

/**
 * DNS Stack - References manually created Route53 and regional ACM resources,
 * plus the CDK-managed CloudFront certificate published to SSM.
 *
 * Shared across all environments (prod, shared-dev, feature branches):
 *
 * 1. Route53 Hosted Zone — created manually (stable nameservers)
 * 2. Regional ACM certificate (eu-central-1) — created manually
 * 3. CloudFront ACM certificate (us-east-1) — managed by
 *    {@link CloudFrontCertificateStack} and imported from SSM
 */
export class DnsStack extends cdk.Stack {
  public readonly hostedZone: route53.IHostedZone;
  public readonly regionalCertificate: acm.ICertificate;
  public readonly cloudFrontCertificate: acm.ICertificate;

  constructor(scope: Construct, id: string, props: DnsStackProps) {
    super(scope, id, props);

    // Import existing hosted zone created manually
    this.hostedZone = route53.HostedZone.fromHostedZoneAttributes(
      this,
      "HostedZone",
      {
        hostedZoneId: props.hostedZoneId,
        zoneName: props.hostedZoneName,
      },
    );

    // Import existing ACM certificate for API Gateway (eu-central-1)
    this.regionalCertificate = acm.Certificate.fromCertificateArn(
      this,
      "RegionalCertificate",
      props.regionalCertificateArn,
    );

    // CloudFront certificate (us-east-1) — ARN published by CloudFrontCertificateStack
    const cloudFrontCertificateArn =
      props.cloudFrontCertificateArn ??
      ssm.StringParameter.valueForStringParameter(
        this,
        CLOUDFRONT_CERTIFICATE_SSM_NAME,
      );

    this.cloudFrontCertificate = acm.Certificate.fromCertificateArn(
      this,
      "CloudFrontCertificate",
      cloudFrontCertificateArn,
    );
  }
}
