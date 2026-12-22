import { describe, expect, it } from "bun:test";
import {
  APEX_URL,
  WWW_HOST,
  buildWwwToApexRedirectFunctionCode,
  loadWwwToApexRedirectHandler,
  type CloudFrontViewerRequest,
  type CloudFrontViewerRequestEvent,
  type CloudFrontViewerResponse,
} from "./www-to-apex-redirect";

function requestEvent(
  host: string,
  uri = "/",
  querystring: CloudFrontViewerRequest["querystring"] = {},
): CloudFrontViewerRequestEvent {
  return {
    request: {
      uri,
      querystring,
      headers: {
        host: { value: host },
      },
    },
  };
}

function isRedirect(result: unknown): result is CloudFrontViewerResponse {
  return (
    typeof result === "object" &&
    result !== null &&
    "statusCode" in result &&
    (result as CloudFrontViewerResponse).statusCode === 301
  );
}

describe("www-to-apex CloudFront Function", () => {
  const handler = loadWwwToApexRedirectHandler({
    blockSeedPath: "/api/dev/seed",
  });

  it("301 redirects www root to the apex origin", () => {
    const result = handler(requestEvent(WWW_HOST, "/"));

    expect(isRedirect(result)).toBe(true);
    if (!isRedirect(result)) {
      return;
    }
    expect(result.statusCode).toBe(301);
    expect(result.statusDescription).toBe("Moved Permanently");
    expect(result.headers?.location.value).toBe(`${APEX_URL}/`);
  });

  it("preserves nested paths on www redirects", () => {
    const result = handler(requestEvent(WWW_HOST, "/teams/herren-1"));

    expect(isRedirect(result)).toBe(true);
    if (!isRedirect(result)) {
      return;
    }
    expect(result.headers?.location.value).toBe(`${APEX_URL}/teams/herren-1`);
  });

  it("preserves query parameters on www redirects", () => {
    const result = handler(
      requestEvent(WWW_HOST, "/spiele", {
        season: { value: "2025" },
        team: { value: "a" },
      }),
    );

    expect(isRedirect(result)).toBe(true);
    if (!isRedirect(result)) {
      return;
    }
    expect(result.headers?.location.value).toBe(
      `${APEX_URL}/spiele?season=2025&team=a`,
    );
  });

  it("preserves multi-value query parameters on www redirects", () => {
    const result = handler(
      requestEvent(WWW_HOST, "/search", {
        tag: {
          value: "indoor",
          multiValue: [{ value: "indoor" }, { value: "youth" }],
        },
        q: { value: "volley" },
      }),
    );

    expect(isRedirect(result)).toBe(true);
    if (!isRedirect(result)) {
      return;
    }
    expect(result.headers?.location.value).toBe(
      `${APEX_URL}/search?tag=indoor&tag=youth&q=volley`,
    );
  });

  it("treats the www host as case-insensitive", () => {
    const result = handler(requestEvent("WWW.VCMUELLHEIM.DE", "/kontakt"));

    expect(isRedirect(result)).toBe(true);
    if (!isRedirect(result)) {
      return;
    }
    expect(result.headers?.location.value).toBe(`${APEX_URL}/kontakt`);
  });

  it("passes through apex host requests unchanged", () => {
    const event = requestEvent("vcmuellheim.de", "/news", {
      page: { value: "2" },
    });
    const result = handler(event);

    expect(result).toBe(event.request);
  });

  it("passes through preview hostnames unchanged", () => {
    const event = requestEvent("dev-feature.new.vcmuellheim.de", "/admin");
    const result = handler(event);

    expect(result).toBe(event.request);
  });

  it("blocks the seed route with 404 after the www check", () => {
    const result = handler(requestEvent("vcmuellheim.de", "/api/dev/seed"));

    expect(result).toEqual({
      statusCode: 404,
      statusDescription: "Not Found",
    });
  });

  it("still redirects www before applying the seed block", () => {
    const result = handler(requestEvent(WWW_HOST, "/api/dev/seed"));

    expect(isRedirect(result)).toBe(true);
    if (!isRedirect(result)) {
      return;
    }
    expect(result.headers?.location.value).toBe(`${APEX_URL}/api/dev/seed`);
  });

  it("embeds the apex redirect and seed block in generated function code", () => {
    const code = buildWwwToApexRedirectFunctionCode({
      blockSeedPath: "/api/dev/seed",
    });

    expect(code).toContain("statusCode: 301");
    expect(code).toContain("Moved Permanently");
    expect(code).toContain(JSON.stringify(WWW_HOST));
    expect(code).toContain(JSON.stringify(APEX_URL));
    expect(code).toContain("/api/dev/seed");
    expect(code).toContain("statusCode: 404");
  });
});
