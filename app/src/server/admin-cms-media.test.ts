import { describe, expect, it } from "vite-plus/test";
import {
  resolveCmsMediaFolderFromS3Key,
  validateNewsGalleryS3Keys,
  validateTeamPictureS3Keys,
} from "./admin-cms-media";

describe("validateNewsGalleryS3Keys", () => {
  it("accepts keys under news/", () => {
    expect(validateNewsGalleryS3Keys(["news/abc.jpg"])).toBeNull();
  });

  it("rejects keys outside news/", () => {
    expect(validateNewsGalleryS3Keys(["members/abc.jpg"])).toMatch(/news\//);
  });

  it("rejects path traversal", () => {
    expect(validateNewsGalleryS3Keys(["news/../secrets.jpg"])).toBeTruthy();
  });
});

describe("validateTeamPictureS3Keys", () => {
  it("accepts keys under teams/", () => {
    expect(validateTeamPictureS3Keys(["teams/uuid-0.jpg"])).toBeNull();
  });

  it("rejects news keys", () => {
    expect(validateTeamPictureS3Keys(["news/abc.jpg"])).toMatch(/teams\//);
  });
});

describe("resolveCmsMediaFolderFromS3Key", () => {
  it("detects news and teams prefixes", () => {
    expect(resolveCmsMediaFolderFromS3Key("news/x.jpg")).toBe("news");
    expect(resolveCmsMediaFolderFromS3Key("teams/x.jpg")).toBe("teams");
  });

  it("rejects invalid keys", () => {
    expect(resolveCmsMediaFolderFromS3Key("members/x.jpg")).toBeNull();
    expect(resolveCmsMediaFolderFromS3Key("teams/../x.jpg")).toBeNull();
  });
});
