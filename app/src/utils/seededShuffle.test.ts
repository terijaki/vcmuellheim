import { describe, expect, it } from "vite-plus/test";
import { DEFAULT_SHUFFLE_SEED, hashStringFnv1a, seededShuffle } from "./seededShuffle";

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
    expect(seededShuffle(sample)).toEqual(seededShuffle(sample, DEFAULT_SHUFFLE_SEED));
  });

  it("hashes the same string to the same FNV-1a value", () => {
    expect(hashStringFnv1a("2026-12-18")).toBe(hashStringFnv1a("2026-12-18"));
    expect(hashStringFnv1a("2026-12-18")).not.toBe(hashStringFnv1a("2026-12-19"));
  });
});
