import { CLOUDFRONT_CERTIFICATE_ARN_SSM_NAME } from "@utils/cloudfront-certificate";
import * as acm from "aws-cdk-lib/aws-certificatemanager";
import * as ssm from "aws-cdk-lib/aws-ssm";
import type { Construct } from "constructs";

/**
 * Import the account-scoped CloudFront ACM certificate via app-region SSM.
 *
 * Call this from the consuming stack (eu-central-1) so the SSM dynamic
 * reference stays local to that stack — no cross-stack CFN exports.
 */
export function importCloudFrontCertificateFromSsm(
  scope: Construct,
  id = "CloudFrontCertificate",
): acm.ICertificate {
  const certificateArn = ssm.StringParameter.valueForStringParameter(
    scope,
    CLOUDFRONT_CERTIFICATE_ARN_SSM_NAME,
  );
  return acm.Certificate.fromCertificateArn(scope, id, certificateArn);
}
