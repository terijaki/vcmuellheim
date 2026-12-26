import {
  CLOUDFRONT_CERTIFICATE_ARN_SSM_NAME,
  CLOUDFRONT_CERTIFICATE_REGION,
  cloudFrontCertificateDomains,
} from "@utils/cloudfront-certificate";
import * as cdk from "aws-cdk-lib";
import * as acm from "aws-cdk-lib/aws-certificatemanager";
import * as iam from "aws-cdk-lib/aws-iam";
import * as route53 from "aws-cdk-lib/aws-route53";
import * as cr from "aws-cdk-lib/custom-resources";
import type { Construct } from "constructs";

export interface CloudFrontCertificateStackProps extends cdk.StackProps {
  /** Manually created Route 53 hosted zone ID (nameservers stay stable). */
  hostedZoneId: string;
  /** Zone apex, e.g. `vcmuellheim.de` or `new.vcmuellheim.de`. */
  hostedZoneName: string;
  /**
   * App region where WebApp/Media stacks run. The certificate ARN is mirrored
   * here as an SSM parameter so consumers can use same-region SSM resolves
   * without CDK cross-region export lock-in.
   */
  consumerRegion: string;
  stackProps?: {
    environment?: string;
  };
}

/**
 * Account-scoped ACM certificate for CloudFront (must live in us-east-1).
 *
 * DNS validation CNAMEs are created in the imported Route 53 zone so renewals
 * keep working. Feature-branch destroy must not include this stack.
 */
export class CloudFrontCertificateStack extends cdk.Stack {
  public readonly certificate: acm.ICertificate;

  constructor(
    scope: Construct,
    id: string,
    props: CloudFrontCertificateStackProps,
  ) {
    super(scope, id, props);

    if (
      props.env?.region &&
      props.env.region !== CLOUDFRONT_CERTIFICATE_REGION
    ) {
      throw new Error(
        `CloudFrontCertificateStack must be deployed in ${CLOUDFRONT_CERTIFICATE_REGION}, got ${props.env.region}`,
      );
    }

    const hostedZone = route53.HostedZone.fromHostedZoneAttributes(
      this,
      "HostedZone",
      {
        hostedZoneId: props.hostedZoneId,
        zoneName: props.hostedZoneName,
      },
    );

    const { domainName, subjectAlternativeNames } =
      cloudFrontCertificateDomains(props.hostedZoneName);

    this.certificate = new acm.Certificate(this, "Certificate", {
      domainName,
      subjectAlternativeNames,
      validation: acm.CertificateValidation.fromDns(hostedZone),
    });

    const cfnCertificate = this.certificate.node
      .defaultChild as acm.CfnCertificate;
    cfnCertificate.applyRemovalPolicy(cdk.RemovalPolicy.RETAIN);

    // Consumers in the app region read the mirrored parameter below.
    new cdk.CfnOutput(this, "CertificateArn", {
      value: this.certificate.certificateArn,
      description:
        "CloudFront ACM certificate ARN (also mirrored to app-region SSM)",
    });

    const parameterName = CLOUDFRONT_CERTIFICATE_ARN_SSM_NAME;
    const putParameterCall: cr.AwsSdkCall = {
      service: "SSM",
      action: "putParameter",
      region: props.consumerRegion,
      parameters: {
        Name: parameterName,
        Value: this.certificate.certificateArn,
        Type: "String",
        Overwrite: true,
        Description: "us-east-1 ACM certificate ARN for CloudFront",
      },
      physicalResourceId: cr.PhysicalResourceId.of(
        `PutCloudFrontCertArn-${props.consumerRegion}`,
      ),
    };

    // Retain the shared SSM parameter together with the retained certificate.
    // CloudFormation deletes old resources during cleanup, after their
    // replacements have written the same parameter.
    new cr.AwsCustomResource(this, "PublishCertificateArnToAppRegion", {
      onCreate: putParameterCall,
      onUpdate: putParameterCall,
      removalPolicy: cdk.RemovalPolicy.RETAIN,
      policy: cr.AwsCustomResourcePolicy.fromStatements([
        new iam.PolicyStatement({
          actions: ["ssm:PutParameter"],
          resources: [
            `arn:aws:ssm:${props.consumerRegion}:${this.account}:parameter${parameterName}`,
          ],
        }),
      ]),
      installLatestAwsSdk: false,
    });
  }
}
