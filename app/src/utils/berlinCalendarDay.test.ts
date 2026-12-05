import dayjs from "dayjs";
import timezone from "dayjs/plugin/timezone";
import utc from "dayjs/plugin/utc";
import { describe, expect, it } from "vite-plus/test";
import { normalizeTickerMatchDate } from "./berlinCalendarDay";

dayjs.extend(utc);
dayjs.extend(timezone);

describe("normalizeTickerMatchDate", () => {
  it("returns undefined when the feed omits a date", () => {
    expect(normalizeTickerMatchDate(undefined)).toBeUndefined();
    expect(normalizeTickerMatchDate("")).toBeUndefined();
  });

  it("parses date strings as Europe/Berlin calendar days", () => {
    expect(normalizeTickerMatchDate("2026-12-05")).toBe("2026-12-05");
  });

  it("formats epoch milliseconds using Europe/Berlin", () => {
    const millis = dayjs.tz("2026-12-05 01:30", "Europe/Berlin").valueOf();
    expect(normalizeTickerMatchDate(millis)).toBe("2026-12-05");
  });
});
