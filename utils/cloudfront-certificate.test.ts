import { describe, expect, it } from "bun:test";
import {
  APP_HOME_REGION,
  CLOUDFRONT_CERTIFICATE_REGION,
  CLOUDFRONT_CERTIFICATE_SSM_NAME,
} from "./cloudfront-certificate";

describe("cloudfront-certificate constants", () => {
  it("keeps the account SSM parameter name stable", () => {
    expect(CLOUDFRONT_CERTIFICATE_SSM_NAME).toBe(
      "/vcmuellheim/acm/cloudfront-certificate-arn",
    );
  });

  it("requires CloudFront certificates in us-east-1", () => {
    expect(CLOUDFRONT_CERTIFICATE_REGION).toBe("us-east-1");
  });

  it("publishes the ARN into the app home region for consumers", () => {
    expect(APP_HOME_REGION).toBe("eu-central-1");
  });
});
