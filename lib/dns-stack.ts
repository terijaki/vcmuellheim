import * as cdk from "aws-cdk-lib";
import * as acm from "aws-cdk-lib/aws-certificatemanager";
import * as route53 from "aws-cdk-lib/aws-route53";
import type { Construct } from "constructs";

export interface DnsStackProps extends cdk.StackProps {
  // Manually created resources in AWS Console
  hostedZoneId: string;
  hostedZoneName: string;
  regionalCertificateArn: string; // Certificate in eu-central-1 for API Gateway
}

/**
 * DNS Stack - References manually created Route53 and regional ACM resources.
 *
 * Hosted zones stay manually created so nameservers remain stable. The
 * CloudFront certificate (us-east-1) is owned by CloudFrontCertificateStack
 * and imported by WebApp/Media via app-region SSM (see
 * `importCloudFrontCertificateFromSsm`).
 */
export class DnsStack extends cdk.Stack {
  public readonly hostedZone: route53.IHostedZone;
  public readonly regionalCertificate: acm.ICertificate;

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
  }
}
