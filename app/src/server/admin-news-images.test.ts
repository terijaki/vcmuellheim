import { describe, expect, it } from "vite-plus/test";
import { isCmsNewsImageContentType } from "./admin-news-images";

describe("isCmsNewsImageContentType", () => {
  it("accepts common image types", () => {
    expect(isCmsNewsImageContentType("image/jpeg")).toBe(true);
    expect(isCmsNewsImageContentType("image/svg+xml")).toBe(true);
  });

  it("rejects non-image types", () => {
    expect(isCmsNewsImageContentType("application/pdf")).toBe(false);
  });
});
