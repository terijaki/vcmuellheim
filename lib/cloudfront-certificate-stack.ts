import {
  APP_HOME_REGION,
  CLOUDFRONT_CERTIFICATE_SSM_NAME,
} from "@utils/cloudfront-certificate";
import * as cdk from "aws-cdk-lib";
import * as acm from "aws-cdk-lib/aws-certificatemanager";
import * as iam from "aws-cdk-lib/aws-iam";
import * as route53 from "aws-cdk-lib/aws-route53";
import * as ssm from "aws-cdk-lib/aws-ssm";
import * as cr from "aws-cdk-lib/custom-resources";
import type { Construct } from "constructs";

export interface CloudFrontCertificateStackProps extends cdk.StackProps {
  /** Manually created Route 53 hosted zone ID (nameservers stay stable). */
  hostedZoneId: string;
  /** Apex domain covered by the certificate (e.g. vcmuellheim.de). */
  hostedZoneName: string;
  stackProps?: {
    environment?: string;
  };
}

/**
 * Account-scoped us-east-1 ACM certificate for CloudFront (apex + wildcard).
 *
 * DNS validation records are created in the imported Route 53 hosted zone so
 * automatic renewals do not depend on manually maintained CNAMEs.
 *
 * The certificate ARN is published to SSM in this region and mirrored into the
 * app home region (`eu-central-1`) so branch-scoped stacks can import it via
 * `valueForStringParameter` without CloudFormation export lock-in.
 *
 * Included in `cdk deploy --all`. Omitted when `CDK_DESTROY=true` so feature
 * branch cleanup never destroys this stack.
 */
export class CloudFrontCertificateStack extends cdk.Stack {
  public readonly certificate: acm.Certificate;
  public readonly certificateArn: string;

  constructor(
    scope: Construct,
    id: string,
    props: CloudFrontCertificateStackProps,
  ) {
    super(scope, id, props);

    const hostedZone = route53.HostedZone.fromHostedZoneAttributes(
      this,
      "HostedZone",
      {
        hostedZoneId: props.hostedZoneId,
        zoneName: props.hostedZoneName,
      },
    );

    this.certificate = new acm.Certificate(this, "CloudFrontCertificate", {
      domainName: props.hostedZoneName,
      subjectAlternativeNames: [`*.${props.hostedZoneName}`],
      validation: acm.CertificateValidation.fromDns(hostedZone),
    });
    this.certificate.applyRemovalPolicy(cdk.RemovalPolicy.RETAIN);

    this.certificateArn = this.certificate.certificateArn;

    new ssm.StringParameter(this, "CloudFrontCertificateArn", {
      parameterName: CLOUDFRONT_CERTIFICATE_SSM_NAME,
      stringValue: this.certificateArn,
      description:
        "us-east-1 ACM certificate ARN for CloudFront (apex + wildcard)",
    });

    // Mirror into the app home region so eu-central-1 stacks can resolve the ARN
    // with valueForStringParameter (same pattern as BunTime), including during
    // CDK_DESTROY synth when this stack is not in the app.
    const homeRegionParameterArn = `arn:aws:ssm:${APP_HOME_REGION}:${this.account}:parameter${CLOUDFRONT_CERTIFICATE_SSM_NAME}`;
    const putParameterCall: cr.AwsSdkCall = {
      service: "SSM",
      action: "putParameter",
      region: APP_HOME_REGION,
      parameters: {
        Name: CLOUDFRONT_CERTIFICATE_SSM_NAME,
        Value: this.certificateArn,
        Type: "String",
        Overwrite: true,
      },
      physicalResourceId: cr.PhysicalResourceId.of(
        `ssm-${APP_HOME_REGION}${CLOUDFRONT_CERTIFICATE_SSM_NAME}`,
      ),
    };

    new cr.AwsCustomResource(this, "PublishCertArnHomeRegion", {
      onCreate: putParameterCall,
      onUpdate: putParameterCall,
      onDelete: {
        service: "SSM",
        action: "deleteParameter",
        region: APP_HOME_REGION,
        parameters: {
          Name: CLOUDFRONT_CERTIFICATE_SSM_NAME,
        },
        ignoreErrorCodesMatching: "ParameterNotFound",
      },
      policy: cr.AwsCustomResourcePolicy.fromStatements([
        new iam.PolicyStatement({
          actions: [
            "ssm:PutParameter",
            "ssm:DeleteParameter",
            "ssm:AddTagsToResource",
          ],
          resources: [homeRegionParameterArn],
        }),
      ]),
    });

    new cdk.CfnOutput(this, "CertificateArn", {
      value: this.certificateArn,
      description:
        "CloudFront ACM certificate ARN (also stored in SSM in us-east-1 and eu-central-1)",
    });
  }
}
