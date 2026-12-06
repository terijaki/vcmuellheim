import { describe, expect, it } from "vite-plus/test";
import socialList from "./Socials";

describe("socialList", () => {
  it("lists Instagram and Facebook only (no Mastodon)", () => {
    const socials = socialList();
    expect(socials.map((s) => s.name)).toEqual(["Instagram", "Facebook"]);
    expect(socials.some((s) => s.name === "Mastodon")).toBe(false);
  });
});
