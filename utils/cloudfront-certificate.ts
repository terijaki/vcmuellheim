/** Region where CloudFront ACM certificates must be issued. */
export const CLOUDFRONT_CERTIFICATE_REGION = "us-east-1" as const;

/**
 * Account-scoped SSM parameter (in the app region, typically eu-central-1)
 * holding the CloudFront ACM certificate ARN from us-east-1.
 */
export const CLOUDFRONT_CERTIFICATE_ARN_SSM_NAME =
  "/vcmuellheim/acm/cloudfront-certificate-arn" as const;

/** Account-scoped CloudFront certificate stack name (never branch-suffixed). */
export function getCloudFrontCertificateStackName(
  isProd: boolean,
): "CloudFrontCertificateStack-Prod" | "CloudFrontCertificateStack-Dev" {
  return isProd
    ? "CloudFrontCertificateStack-Prod"
    : "CloudFrontCertificateStack-Dev";
}

/** Apex + wildcard names covered by the CloudFront certificate. */
export function cloudFrontCertificateDomains(hostedZoneName: string): {
  domainName: string;
  subjectAlternativeNames: [string];
} {
  return {
    domainName: hostedZoneName,
    subjectAlternativeNames: [`*.${hostedZoneName}`],
  };
}
