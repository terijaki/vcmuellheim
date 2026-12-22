import dayjs from "dayjs";
import { describe, expect, it } from "bun:test";
import { clubHasMatchesToday, shouldShowLiveLink } from "./showLiveLink";

const today = dayjs("2026-10-10T18:00:00");

describe("clubHasMatchesToday", () => {
  it("returns true for a scheduled match today in the future range", () => {
    expect(
      clubHasMatchesToday(
        [{ date: "2026-10-10" }],
        [{ date: "2026-10-09" }],
        today,
      ),
    ).toBe(true);
  });

  it("returns true for a finished match today only present in the past range", () => {
    expect(
      clubHasMatchesToday(
        [{ date: "2026-10-11" }],
        [{ date: "2026-10-10" }],
        today,
      ),
    ).toBe(true);
  });

  it("returns false when no matches are dated today", () => {
    expect(
      clubHasMatchesToday(
        [{ date: "2026-10-11" }],
        [{ date: "2026-10-09" }],
        today,
      ),
    ).toBe(false);
  });

  it("ignores matches without a valid date", () => {
    expect(clubHasMatchesToday([{ date: "not-a-date" }], [], today)).toBe(
      false,
    );
  });
});

describe("shouldShowLiveLink", () => {
  it("returns false while data is still loading", () => {
    expect(
      shouldShowLiveLink({
        isPending: true,
        hasClubMatchesToday: true,
      }),
    ).toBe(false);
  });

  it("returns false when there are no matches today", () => {
    expect(
      shouldShowLiveLink({
        isPending: false,
        hasClubMatchesToday: false,
      }),
    ).toBe(false);
  });

  it("returns true on a club match day", () => {
    expect(
      shouldShowLiveLink({
        isPending: false,
        hasClubMatchesToday: true,
      }),
    ).toBe(true);
  });
});
