import { describe, expect, it } from "bun:test";
import {
  CLOUDFRONT_CERTIFICATE_ARN_SSM_NAME,
  CLOUDFRONT_CERTIFICATE_REGION,
  cloudFrontCertificateDomains,
  getCloudFrontCertificateStackName,
} from "./cloudfront-certificate";

describe("cloudfront-certificate helpers", () => {
  it("keeps the CloudFront certificate region as us-east-1", () => {
    expect(CLOUDFRONT_CERTIFICATE_REGION).toBe("us-east-1");
  });

  it("keeps the account-scoped SSM parameter name", () => {
    expect(CLOUDFRONT_CERTIFICATE_ARN_SSM_NAME).toBe(
      "/vcmuellheim/acm/cloudfront-certificate-arn",
    );
  });

  it("uses account-scoped stack names without branch suffixes", () => {
    expect(getCloudFrontCertificateStackName(true)).toBe(
      "CloudFrontCertificateStack-Prod",
    );
    expect(getCloudFrontCertificateStackName(false)).toBe(
      "CloudFrontCertificateStack-Dev",
    );
  });

  it("covers apex and wildcard for a hosted zone", () => {
    expect(cloudFrontCertificateDomains("new.vcmuellheim.de")).toEqual({
      domainName: "new.vcmuellheim.de",
      subjectAlternativeNames: ["*.new.vcmuellheim.de"],
    });
    expect(cloudFrontCertificateDomains("vcmuellheim.de")).toEqual({
      domainName: "vcmuellheim.de",
      subjectAlternativeNames: ["*.vcmuellheim.de"],
    });
  });
});
