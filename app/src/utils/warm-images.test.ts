import { describe, expect, it } from "vite-plus/test";
import { selectRankingLogoUrls, selectUniqueLogoUrls } from "./warm-images";

describe("selectUniqueLogoUrls", () => {
  it("keeps first-seen unique logo URLs and skips empty values", () => {
    expect(
      selectUniqueLogoUrls([
        "https://cdn.example/a.png",
        null,
        "https://cdn.example/b.png",
        "https://cdn.example/a.png",
        undefined,
        "",
        "https://cdn.example/c.png",
      ]),
    ).toEqual([
      "https://cdn.example/a.png",
      "https://cdn.example/b.png",
      "https://cdn.example/c.png",
    ]);
  });
});

describe("selectRankingLogoUrls", () => {
  it("collects unique team logo URLs across league rankings", () => {
    expect(
      selectRankingLogoUrls({
        "league-a": {
          teams: [
            { logoUrl: "https://cdn.example/a.png" },
            { logoUrl: "https://cdn.example/b.png" },
          ],
        },
        "league-b": {
          teams: [
            { logoUrl: "https://cdn.example/a.png" },
            { logoUrl: null },
            { logoUrl: "https://cdn.example/c.png" },
          ],
        },
      }),
    ).toEqual([
      "https://cdn.example/a.png",
      "https://cdn.example/b.png",
      "https://cdn.example/c.png",
    ]);
  });
});
