import { describe, expect, it } from "bun:test";
import {
  compareLiveTickerMatches,
  sortLiveTickerMatches,
  type LiveTickerMatchSortKey,
} from "./liveTickerSort";

const makeSortable = (
  overrides: Partial<LiveTickerMatchSortKey> &
    Pick<LiveTickerMatchSortKey, "matchUuid">,
): LiveTickerMatchSortKey => ({
  isFinished: false,
  matchDate: "2026-12-05",
  matchTime: "14:00",
  ...overrides,
});

describe("compareLiveTickerMatches", () => {
  it("lists ongoing matches before finished ones regardless of start time", () => {
    const ongoing = makeSortable({
      matchUuid: "live-late",
      matchTime: "20:00",
      isFinished: false,
    });
    const finished = makeSortable({
      matchUuid: "done-early",
      matchTime: "10:00",
      isFinished: true,
    });

    expect(compareLiveTickerMatches(ongoing, finished)).toBeLessThan(0);
    expect(compareLiveTickerMatches(finished, ongoing)).toBeGreaterThan(0);
  });

  it("sorts by start time within the same status group", () => {
    const earlier = makeSortable({
      matchUuid: "a",
      matchTime: "14:00",
      isFinished: false,
    });
    const later = makeSortable({
      matchUuid: "b",
      matchTime: "18:00",
      isFinished: false,
    });

    expect(compareLiveTickerMatches(earlier, later)).toBeLessThan(0);
  });

  it("uses match uuid as a stable tie-breaker", () => {
    const first = makeSortable({ matchUuid: "match-a", matchTime: "14:00" });
    const second = makeSortable({ matchUuid: "match-b", matchTime: "14:00" });

    expect(compareLiveTickerMatches(first, second)).toBeLessThan(0);
  });
});

describe("sortLiveTickerMatches", () => {
  it("orders ongoing first, then finished, each by start time", () => {
    const input = [
      makeSortable({
        matchUuid: "done-late",
        matchTime: "20:00",
        isFinished: true,
      }),
      makeSortable({
        matchUuid: "live-late",
        matchTime: "18:00",
        isFinished: false,
      }),
      makeSortable({
        matchUuid: "done-early",
        matchTime: "12:00",
        isFinished: true,
      }),
      makeSortable({
        matchUuid: "live-early",
        matchTime: "14:00",
        isFinished: false,
      }),
    ];

    expect(
      sortLiveTickerMatches(input).map((match) => match.matchUuid),
    ).toEqual(["live-early", "live-late", "done-early", "done-late"]);
  });
});
