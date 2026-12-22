import { describe, expect, it } from "bun:test";
import {
  DEFAULT_SHUFFLE_SEED,
  hashStringFnv1a,
  pickDailyTeamPictureKey,
  seededShuffle,
} from "./seededShuffle";

describe("seededShuffle", () => {
  const sample = ["a", "b", "c", "d", "e", "f", "g", "h"];

  it("returns the same order for the same seed", () => {
    const first = seededShuffle(sample, "2026-12-18");
    const second = seededShuffle(sample, "2026-12-18");
    expect(first).toEqual(second);
  });

  it("returns different orders for different date seeds", () => {
    const dayA = seededShuffle(sample, "2026-12-18");
    const dayB = seededShuffle(sample, "2026-12-19");
    expect(dayA).not.toEqual(dayB);
    expect(dayA.slice().sort()).toEqual(sample.slice().sort());
    expect(dayB.slice().sort()).toEqual(sample.slice().sort());
  });

  it("does not mutate the input array", () => {
    const input = [...sample];
    const copy = [...input];
    seededShuffle(input, "2026-01-15");
    expect(input).toEqual(copy);
  });

  it("uses a deterministic fallback when the seed is omitted", () => {
    expect(seededShuffle(sample)).toEqual(
      seededShuffle(sample, DEFAULT_SHUFFLE_SEED),
    );
  });

  it("hashes the same string to the same FNV-1a value", () => {
    expect(hashStringFnv1a("2026-12-18")).toBe(hashStringFnv1a("2026-12-18"));
    expect(hashStringFnv1a("2026-12-18")).not.toBe(
      hashStringFnv1a("2026-12-19"),
    );
  });
});

describe("pickDailyTeamPictureKey", () => {
  const keys = ["teams/a.jpg", "teams/b.jpg", "teams/c.jpg", "teams/d.jpg"];

  it("returns undefined for empty or undefined pictureS3Keys", () => {
    expect(
      pickDailyTeamPictureKey(undefined, "team-1", "2026-12-18"),
    ).toBeUndefined();
    expect(pickDailyTeamPictureKey([], "team-1", "2026-12-18")).toBeUndefined();
  });

  it("returns the sole item when pictureS3Keys has length 1", () => {
    expect(
      pickDailyTeamPictureKey(["teams/only.jpg"], "team-1", "2026-12-18"),
    ).toBe("teams/only.jpg");
  });

  it("is deterministic for the same (seed, teamId)", () => {
    const first = pickDailyTeamPictureKey(keys, "team-1", "2026-12-18");
    const second = pickDailyTeamPictureKey(keys, "team-1", "2026-12-18");
    expect(first).toBe(second);
    expect(first).toBeDefined();
    expect(keys.some((key) => key === first)).toBe(true);
  });

  it("varies across different day seeds", () => {
    const picks = new Set(
      Array.from({ length: 14 }, (_, i) =>
        pickDailyTeamPictureKey(
          keys,
          "team-1",
          `2026-12-${String(i + 1).padStart(2, "0")}`,
        ),
      ),
    );
    expect(picks.size).toBeGreaterThan(1);
  });

  it("picks independently across different teamIds", () => {
    const seed = "2026-12-18";
    const teamA = pickDailyTeamPictureKey(keys, "team-a", seed);
    const teamB = pickDailyTeamPictureKey(keys, "team-b", seed);
    // Independence: both are valid picks; across many teams at least one differs.
    const picks = Array.from({ length: 20 }, (_, i) =>
      pickDailyTeamPictureKey(keys, `team-${i}`, seed),
    );
    expect(new Set(picks).size).toBeGreaterThan(1);
    expect(teamA).toBeDefined();
    expect(teamB).toBeDefined();
    expect(keys.some((key) => key === teamA)).toBe(true);
    expect(keys.some((key) => key === teamB)).toBe(true);
  });

  it("uses DEFAULT_SHUFFLE_SEED when seed is omitted", () => {
    expect(pickDailyTeamPictureKey(keys, "team-1")).toBe(
      pickDailyTeamPictureKey(keys, "team-1", DEFAULT_SHUFFLE_SEED),
    );
  });
});
