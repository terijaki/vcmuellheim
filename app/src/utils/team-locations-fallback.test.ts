import { describe, expect, it, vi } from "vite-plus/test";
import { loadTeamLocationsOrEmpty } from "./team-locations-fallback";

describe("loadTeamLocationsOrEmpty", () => {
  it("returns loaded locations when the lookup succeeds", async () => {
    const result = await loadTeamLocationsOrEmpty(async () => ({
      items: [{ id: "loc-1", name: "Sporthalle Nord" }],
    }));
    expect(result.items).toEqual([{ id: "loc-1", name: "Sporthalle Nord" }]);
  });

  it("falls back to an empty list when the locations lookup fails", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const result = await loadTeamLocationsOrEmpty(async () => {
      throw new Error("locations unavailable");
    });
    expect(result.items).toEqual([]);
    expect(errorSpy).toHaveBeenCalled();
    errorSpy.mockRestore();
  });
});
