import dayjs from "dayjs";
import de from "dayjs/locale/de";
import weekday from "dayjs/plugin/weekday";

dayjs.locale(de);
dayjs.extend(weekday);

export type TrainingScheduleLike = {
  days: number[];
  startTime: string;
  endTime: string;
  locationId: string;
};

export type LocationLike = {
  id: string;
  name: string;
};

function formatDays(days: number[], compact: boolean): string {
  const names = days.map((d) =>
    dayjs()
      .weekday(d)
      .format(compact ? "dd" : "dddd"),
  );
  if (names.length === 0) return "";
  if (names.length === 1) return names[0];
  if (names.length === 2) return `${names[0]} & ${names[1]}`;
  return `${names.slice(0, -1).join(", ")} & ${names[names.length - 1]}`;
}

export function formatTrainingSlot(
  schedule: TrainingScheduleLike,
  locations: readonly LocationLike[] | undefined,
  options: { compact?: boolean } = {},
): string {
  const compact = Boolean(options.compact);
  const days = formatDays(schedule.days, compact);
  const time = compact
    ? `${schedule.startTime}–${schedule.endTime}`
    : `${schedule.startTime}–${schedule.endTime} Uhr`;
  const location = locations?.find((loc) => loc.id === schedule.locationId);
  const hall = location?.name ? ` · ${location.name}` : "";
  if (!days) return `${time}${hall}`;
  return `${days} ${time}${hall}`;
}

export function formatTrainingSlots(
  schedules: readonly TrainingScheduleLike[] | undefined,
  locations: readonly LocationLike[] | undefined,
  options: { compact?: boolean } = {},
): string[] {
  if (!schedules?.length) return [];
  return schedules.map((schedule) =>
    formatTrainingSlot(schedule, locations, options),
  );
}
