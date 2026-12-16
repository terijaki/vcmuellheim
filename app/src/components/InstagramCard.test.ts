import { describe, expect, it } from "vite-plus/test";
import { captionLineClamp, instagramVideoPreload } from "./InstagramCard";

describe("captionLineClamp", () => {
  it("reserves fewer caption lines when hashtags are shown", () => {
    expect(captionLineClamp(0)).toBeGreaterThan(captionLineClamp(3));
  });
});

describe("instagramVideoPreload", () => {
  it("uses auto when the Instagram tab is visible and none while Activity-hidden", () => {
    expect(instagramVideoPreload(true)).toBe("auto");
    expect(instagramVideoPreload(false)).toBe("none");
  });
});
