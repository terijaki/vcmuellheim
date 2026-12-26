import { CLOUDFRONT_CERTIFICATE_SSM_NAME } from "@utils/cloudfront-certificate";
import * as acm from "aws-cdk-lib/aws-certificatemanager";
import * as ssm from "aws-cdk-lib/aws-ssm";
import type { Construct } from "constructs";

/**
 * Resolve the shared CloudFront certificate inside the consuming stack.
 * Each consumer gets its own SSM parameter, avoiding CloudFormation exports.
 */
export function importCloudFrontCertificateFromSsm(
  scope: Construct,
): acm.ICertificate {
  const certificateArn = ssm.StringParameter.valueForStringParameter(
    scope,
    CLOUDFRONT_CERTIFICATE_SSM_NAME,
  );
  return acm.Certificate.fromCertificateArn(
    scope,
    "CloudFrontCertificate",
    certificateArn,
  );
}
