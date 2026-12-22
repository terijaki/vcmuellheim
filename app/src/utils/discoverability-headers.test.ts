import { describe, expect, it } from "bun:test";
import {
  PLAIN_TEXT_DISCOVERY_HEADERS,
  RSS_FEED_HEADERS,
} from "./discoverability-headers";

describe("discoverability feed headers", () => {
  it("caches plain-text agent feeds for one hour", () => {
    expect(PLAIN_TEXT_DISCOVERY_HEADERS["Content-Type"]).toBe(
      "text/plain; charset=utf-8",
    );
    expect(PLAIN_TEXT_DISCOVERY_HEADERS["Cache-Control"]).toBe(
      "public, max-age=3600, s-maxage=3600",
    );
  });

  it("serves RSS with application/rss+xml and matching cache", () => {
    expect(RSS_FEED_HEADERS["Content-Type"]).toBe(
      "application/rss+xml; charset=utf-8",
    );
    expect(RSS_FEED_HEADERS["Cache-Control"]).toBe(
      "public, max-age=3600, s-maxage=3600",
    );
  });
});
