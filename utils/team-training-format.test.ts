import { describe, expect, it } from "bun:test";
import { formatTrainingSlot } from "./team-training-format";

const locations = [{ id: "hall-1", name: "Römerhalle Müllheim" }];

describe("formatTrainingSlot", () => {
  const schedule = {
    days: [1],
    startTime: "19:00",
    endTime: "21:00",
    locationId: "hall-1",
  };

  it("appends Uhr on desktop and keeps hall after the time", () => {
    const formatted = formatTrainingSlot(schedule, locations, {
      compact: false,
    });
    expect(formatted).toMatch(/19:00–21:00 Uhr · Römerhalle Müllheim$/);
    expect(formatted).toContain("Uhr");
    expect(formatted).not.toMatch(/Uhr ·.*Uhr/);
  });

  it("keeps compact mobile format without Uhr", () => {
    const formatted = formatTrainingSlot(schedule, locations, {
      compact: true,
    });
    expect(formatted).toMatch(/19:00–21:00 · Römerhalle Müllheim$/);
    expect(formatted).not.toContain("Uhr");
  });
});
