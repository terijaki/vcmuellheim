import { describe, expect, it } from "vite-plus/test";
import { shouldUseClubLogoFallback } from "./ClubLogo";
import { clubLogoProxyUrl } from "@webapp/utils/club-logo";

describe("shouldUseClubLogoFallback", () => {
  it("uses fallback when there is no logo URL", () => {
    expect(shouldUseClubLogoFallback(null, null)).toBe(true);
    expect(shouldUseClubLogoFallback(undefined, null)).toBe(true);
  });

  it("uses fallback when the current logo URL failed to load", () => {
    const url = clubLogoProxyUrl("club-1");
    expect(shouldUseClubLogoFallback(url, url)).toBe(true);
  });

  it("retries the image when the logo URL changes after a failure", () => {
    const failedUrl = clubLogoProxyUrl("club-1");
    const nextUrl = clubLogoProxyUrl("club-2");
    expect(shouldUseClubLogoFallback(nextUrl, failedUrl)).toBe(false);
  });
});
