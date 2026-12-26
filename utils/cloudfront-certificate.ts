/** Account-scoped SSM parameter holding the us-east-1 CloudFront ACM certificate ARN. */
export const CLOUDFRONT_CERTIFICATE_SSM_NAME =
  "/vcmuellheim/acm/cloudfront-certificate-arn" as const;

/** Region where CloudFront ACM certificates must be issued. */
export const CLOUDFRONT_CERTIFICATE_REGION = "us-east-1" as const;

/** Primary app region that consumes the certificate ARN via SSM. */
export const APP_HOME_REGION = "eu-central-1" as const;
