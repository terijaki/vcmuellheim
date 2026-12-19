/**
 * CloudFront viewer-request helper: 301 www → apex, optionally block /api/dev/seed.
 *
 * The deployed edge source is a self-contained JS string (CloudFront Functions
 * cannot import modules). Unit tests execute that same source via Function().
 */

import { Club } from "@project.config";

export const WWW_HOST = `www.${Club.domain}`;
export const APEX_URL = Club.url;

export type CloudFrontQueryValue = {
  value: string;
  multiValue?: Array<{ value: string }>;
};

export type CloudFrontViewerRequest = {
  uri: string;
  querystring: Record<string, CloudFrontQueryValue>;
  headers: Record<string, { value: string }>;
};

export type CloudFrontViewerRequestEvent = {
  request: CloudFrontViewerRequest;
};

export type CloudFrontViewerResponse = {
  statusCode: number;
  statusDescription: string;
  headers?: Record<string, { value: string }>;
};

export type CloudFrontViewerRequestHandler = (
  event: CloudFrontViewerRequestEvent,
) => CloudFrontViewerRequest | CloudFrontViewerResponse;

export type WwwToApexRedirectFunctionOptions = {
  /** Host that should 301 to the apex (case-insensitive at runtime). */
  wwwHost?: string;
  /** Absolute origin used in Location, e.g. https://vcmuellheim.de */
  apexUrl?: string;
  /** When set, requests for this exact URI return 404 after the www check. */
  blockSeedPath?: string;
};

/**
 * Build CloudFront Function source for viewer-request.
 * Kept ES5-compatible for the default CloudFront Function runtime.
 */
export function buildWwwToApexRedirectFunctionCode(
  options: WwwToApexRedirectFunctionOptions = {},
): string {
  const wwwHost = options.wwwHost ?? WWW_HOST;
  const apexUrl = options.apexUrl ?? APEX_URL;
  const blockSeedPath = options.blockSeedPath;

  const seedBlock = blockSeedPath
    ? `
  if (request.uri === ${JSON.stringify(blockSeedPath)}) {
    return { statusCode: 404, statusDescription: 'Not Found' };
  }`
    : "";

  return `function handler(event) {
  var request = event.request;
  var hostHeader = request.headers.host;
  var host = hostHeader && hostHeader.value;
  if (host && host.toLowerCase() === ${JSON.stringify(wwwHost)}) {
    var querystring = request.querystring;
    var parts = [];
    for (var key in querystring) {
      if (!Object.prototype.hasOwnProperty.call(querystring, key)) {
        continue;
      }
      var entry = querystring[key];
      var values = entry.multiValue || [{ value: entry.value }];
      for (var i = 0; i < values.length; i++) {
        parts.push(encodeURIComponent(key) + '=' + encodeURIComponent(values[i].value));
      }
    }
    var location = ${JSON.stringify(apexUrl)} + request.uri + (parts.length > 0 ? '?' + parts.join('&') : '');
    return {
      statusCode: 301,
      statusDescription: 'Moved Permanently',
      headers: {
        location: { value: location }
      }
    };
  }${seedBlock}
  return request;
}`;
}

/** Load the edge handler from the same source CloudFront deploys. */
export function loadWwwToApexRedirectHandler(
  options: WwwToApexRedirectFunctionOptions = {},
): CloudFrontViewerRequestHandler {
  const source = buildWwwToApexRedirectFunctionCode(options);
  // CloudFront Functions expose a top-level `handler`; run that source in tests.
  const factory = new Function(`${source}\nreturn handler;`);
  return factory() as CloudFrontViewerRequestHandler;
}
