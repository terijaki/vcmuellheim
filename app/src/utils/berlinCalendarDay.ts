import dayjs, { type Dayjs } from "dayjs";
import timezone from "dayjs/plugin/timezone";
import utc from "dayjs/plugin/utc";

dayjs.extend(utc);
dayjs.extend(timezone);

export const BERLIN_TZ = "Europe/Berlin";

export function berlinCalendarToday(now: Dayjs = dayjs()): string {
  return now.tz(BERLIN_TZ).format("YYYY-MM-DD");
}

export function berlinCalendarYesterday(now: Dayjs = dayjs()): string {
  return now.tz(BERLIN_TZ).subtract(1, "day").format("YYYY-MM-DD");
}

/** Parse ticker/scheduling values as a Berlin calendar day (`YYYY-MM-DD`). */
export function normalizeTickerMatchDate(
  matchDate: string | number | undefined,
): string | undefined {
  if (matchDate === undefined || matchDate === "") {
    return undefined;
  }

  const parsed =
    typeof matchDate === "number"
      ? dayjs(matchDate).tz(BERLIN_TZ)
      : dayjs.tz(matchDate, BERLIN_TZ);
  if (!parsed.isValid()) {
    return undefined;
  }

  return parsed.format("YYYY-MM-DD");
}

export function isBerlinCalendarDay(
  date: string | number | null | undefined,
  now: Dayjs = dayjs(),
): boolean {
  const normalized = normalizeTickerMatchDate(date === null ? undefined : date);
  if (!normalized) {
    return false;
  }
  return normalized === berlinCalendarToday(now);
}
