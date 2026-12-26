import { describe, expect, it } from "bun:test";
import {
  shouldDeployAccountOpsStacks,
  shouldDeployCloudFrontCertificateStack,
} from "./cdk-deploy";

describe("shouldDeployAccountOpsStacks", () => {
  it("deploys for production regardless of branch", () => {
    expect(shouldDeployAccountOpsStacks({ isProd: true, branch: "" })).toBe(
      true,
    );
    expect(
      shouldDeployAccountOpsStacks({ isProd: true, branch: "feat-foo" }),
    ).toBe(true);
  });

  it("deploys for shared dev when branch is empty (main)", () => {
    expect(shouldDeployAccountOpsStacks({ isProd: false, branch: "" })).toBe(
      true,
    );
  });

  it("skips for feature branches in dev", () => {
    expect(
      shouldDeployAccountOpsStacks({ isProd: false, branch: "feat-foo" }),
    ).toBe(false);
  });
});

describe("shouldDeployCloudFrontCertificateStack", () => {
  it("deploys the shared certificate stack for normal deploys", () => {
    expect(shouldDeployCloudFrontCertificateStack({ isDestroy: false })).toBe(
      true,
    );
  });

  it("excludes the shared certificate stack during branch destroy", () => {
    expect(shouldDeployCloudFrontCertificateStack({ isDestroy: true })).toBe(
      false,
    );
  });
});
