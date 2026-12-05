import { describe, expect, it } from "vitest";
import { shouldShowLiveLink } from "./showLiveLink";

describe("shouldShowLiveLink", () => {
  it("returns false while data is still loading", () => {
    expect(
      shouldShowLiveLink({
        isPending: true,
        hasTickerMatchesToday: true,
        hasUpcomingMatchesToday: true,
      }),
    ).toBe(false);
  });

  it("returns false when there is no match-day activity", () => {
    expect(
      shouldShowLiveLink({
        isPending: false,
        hasTickerMatchesToday: false,
        hasUpcomingMatchesToday: false,
      }),
    ).toBe(false);
  });

  it("returns true when our teams have live ticker matches today", () => {
    expect(
      shouldShowLiveLink({
        isPending: false,
        hasTickerMatchesToday: true,
        hasUpcomingMatchesToday: false,
      }),
    ).toBe(true);
  });

  it("returns true when our teams only have scheduled matches today", () => {
    expect(
      shouldShowLiveLink({
        isPending: false,
        hasTickerMatchesToday: false,
        hasUpcomingMatchesToday: true,
      }),
    ).toBe(true);
  });
});
