import { describe, expect, it } from "bun:test";
import { BUN_LAMBDA_WRITABLE_ENV } from "./lambda-env";

describe("BUN_LAMBDA_WRITABLE_ENV", () => {
  it("points every cache path under /tmp", () => {
    for (const value of Object.values(BUN_LAMBDA_WRITABLE_ENV)) {
      expect(value === "/tmp" || value.startsWith("/tmp/")).toBe(true);
    }
  });
});
