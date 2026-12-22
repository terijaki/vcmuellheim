/**
 * CMS API keys. The bearer token is returned once at creation.
 * DynamoDB stores a hash, the owning member, one or more scopes, and a one-year expiry.
 */

import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { apiKeyRepository } from "@/lib/db/repositories/content-entities-repository";
import { memberRepository } from "@/lib/db/repositories/member-repository";
import {
  apiKeySchema,
  apiKeyScopeSchema,
  createApiKeyInputSchema,
  memberSchema,
  publicApiKeySchema,
} from "@/lib/db/schemas";
import type { ApiKey, PublicApiKey } from "@/lib/db/types";
import dayjs from "dayjs";
import { z } from "zod";
import { parseServerArray } from "./schema-parse";

export type ApiKeyScope = z.infer<typeof apiKeyScopeSchema>;

const TOKEN_MARKER = "vcm_";
const TOKEN_PREFIX_LENGTH = 12;
const SCRYPT_PREFIX = "scrypt$";
const SCRYPT_SALT_BYTES = 16;
const SCRYPT_DERIVED_BYTES = 32;
const SCRYPT_OPTIONS = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

export type ApiKeyAuthReason =
  | "missing_token"
  | "malformed_token"
  | "invalid_token"
  | "expired"
  | "wrong_scope"
  | "member_ineligible"
  | "admin_required";

export type AuthenticateApiKeyOptions = {
  requireAdmin?: boolean;
  now?: Date;
};

export type ApiKeyAccess =
  | { ok: true; apiKey: PublicApiKey; memberId: string }
  | {
      ok: false;
      status: 401 | 403;
      code: "unauthorized" | "forbidden";
      reason: ApiKeyAuthReason;
      message: string;
    };

function authFailure(
  status: 401 | 403,
  code: "unauthorized" | "forbidden",
  reason: ApiKeyAuthReason,
  message: string,
): Extract<ApiKeyAccess, { ok: false }> {
  return { ok: false, status, code, reason, message };
}

function isCmsRole(role: string | undefined): role is "Admin" | "Moderator" {
  return role === "Admin" || role === "Moderator";
}

function hashSecret(secret: string): string {
  const salt = randomBytes(SCRYPT_SALT_BYTES);
  const derived = scryptSync(
    secret,
    salt,
    SCRYPT_DERIVED_BYTES,
    SCRYPT_OPTIONS,
  );
  return `${SCRYPT_PREFIX}${salt.toString("base64url")}$${derived.toString("base64url")}`;
}

function secretsMatch(storedHash: string, secret: string): boolean {
  if (!storedHash.startsWith(SCRYPT_PREFIX)) return false;
  const payload = storedHash.slice(SCRYPT_PREFIX.length);
  const separator = payload.indexOf("$");
  if (separator <= 0) return false;

  const salt = Buffer.from(payload.slice(0, separator), "base64url");
  const expected = Buffer.from(payload.slice(separator + 1), "base64url");
  if (salt.length === 0 || expected.length === 0) return false;

  const derived = scryptSync(secret, salt, expected.length, SCRYPT_OPTIONS);
  if (derived.length !== expected.length) return false;
  return timingSafeEqual(derived, expected);
}

function parseToken(token: string): { id: string; secret: string } | null {
  if (!token.startsWith(TOKEN_MARKER)) return null;
  const body = token.slice(TOKEN_MARKER.length);
  if (body.length < 38 || body[36] !== "_") return null;
  const id = body.slice(0, 36);
  const secret = body.slice(37);
  if (!zUuid(id) || secret.length < 16) return null;
  return { id, secret };
}

function zUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    value,
  );
}

export function apiKeyExpiresAt(createdAt: string): string {
  return dayjs(createdAt).add(1, "year").toISOString();
}

function isSameUtcMinute(left: string, right: string): boolean {
  return left.slice(0, 16) === right.slice(0, 16);
}

function toPublicApiKey(key: ApiKey): PublicApiKey {
  return publicApiKeySchema.parse({
    id: key.id,
    type: key.type,
    label: key.label,
    memberId: key.memberId,
    scope: key.scope,
    prefix: key.prefix,
    createdAt: key.createdAt,
    expiresAt: key.expiresAt,
    ...(key.lastUsedAt ? { lastUsedAt: key.lastUsedAt } : {}),
  });
}

async function getMemberCmsRole(
  memberId: string,
): Promise<"Admin" | "Moderator" | null> {
  const memberRecord = await memberRepository.getById(memberId);
  if (!memberRecord) return null;
  const member = memberSchema.safeParse(memberRecord);
  if (!member.success || !isCmsRole(member.data.authRole)) return null;
  return member.data.authRole;
}

export async function createApiKey(input: {
  label: string;
  memberId: string;
  scope: ApiKeyScope | ApiKeyScope[];
}): Promise<{ apiKey: PublicApiKey; token: string }> {
  const parsed = createApiKeyInputSchema.parse(input);
  if (!(await getMemberCmsRole(parsed.memberId))) {
    throw new Error(
      "Nur Admins und Moderatoren können einen Schlüssel erhalten",
    );
  }

  const id = crypto.randomUUID();
  const secret = randomBytes(32).toString("base64url");
  const token = `${TOKEN_MARKER}${id}_${secret}`;
  const createdAt = new Date().toISOString();
  const record: ApiKey = {
    id,
    type: "apiKey",
    label: parsed.label,
    memberId: parsed.memberId,
    scope: parsed.scope,
    secretHash: hashSecret(secret),
    prefix: token.slice(0, TOKEN_PREFIX_LENGTH),
    createdAt,
    expiresAt: apiKeyExpiresAt(createdAt),
  };

  await apiKeyRepository.create(record);
  return { apiKey: toPublicApiKey(record), token };
}

export async function listApiKeys(): Promise<PublicApiKey[]> {
  const records = await apiKeyRepository.listAll();
  const keys = parseServerArray(
    apiKeySchema,
    records,
    "Failed to parse API keys",
  );
  keys.sort((left, right) => right.createdAt.localeCompare(left.createdAt));
  return keys.map((key) => toPublicApiKey(key));
}

export async function deleteApiKey(id: string): Promise<{ success: true }> {
  const existing = await apiKeyRepository.getById(id);
  if (!existing) throw new Error("API-Schlüssel nicht gefunden");
  await apiKeyRepository.delete(id);
  return { success: true };
}

export async function authenticateApiKey(
  authorizationHeader: string | null,
  requiredScope: ApiKeyScope,
  options: AuthenticateApiKeyOptions = {},
): Promise<ApiKeyAccess> {
  const now = options.now ?? new Date();
  const header = authorizationHeader ?? "";
  if (!header.trim()) {
    return authFailure(
      401,
      "unauthorized",
      "missing_token",
      "Authorization header with Bearer API key is required",
    );
  }
  if (!header.startsWith("Bearer ")) {
    return authFailure(
      401,
      "unauthorized",
      "malformed_token",
      "Authorization must use Bearer scheme with a CMS API key",
    );
  }

  const presented = header.slice("Bearer ".length).trim();
  if (!presented) {
    return authFailure(
      401,
      "unauthorized",
      "missing_token",
      "Authorization header with Bearer API key is required",
    );
  }

  const parsedToken = parseToken(presented);
  if (!parsedToken) {
    return authFailure(
      401,
      "unauthorized",
      "malformed_token",
      "API key format is invalid (expected vcm_<uuid>_<secret>)",
    );
  }

  const keyRecord = await apiKeyRepository.getById(parsedToken.id);
  if (!keyRecord) {
    return authFailure(
      401,
      "unauthorized",
      "invalid_token",
      "API key is invalid",
    );
  }

  const record = apiKeySchema.safeParse(keyRecord);
  if (!record.success) {
    return authFailure(
      401,
      "unauthorized",
      "invalid_token",
      "API key is invalid",
    );
  }
  if (!secretsMatch(record.data.secretHash, parsedToken.secret)) {
    return authFailure(
      401,
      "unauthorized",
      "invalid_token",
      "API key is invalid",
    );
  }

  const nowIso = now.toISOString();
  if (!dayjs(record.data.expiresAt).isAfter(now)) {
    return authFailure(401, "unauthorized", "expired", "API key has expired");
  }
  if (!record.data.scope.includes(requiredScope)) {
    return authFailure(
      403,
      "forbidden",
      "wrong_scope",
      `API key scopes [${record.data.scope.join(", ")}] do not allow this action (required: "${requiredScope}")`,
    );
  }
  const memberRole = await getMemberCmsRole(record.data.memberId);
  if (!memberRole) {
    return authFailure(
      403,
      "forbidden",
      "member_ineligible",
      "API key owner no longer has CMS access",
    );
  }
  if (options.requireAdmin && memberRole !== "Admin") {
    return authFailure(
      403,
      "forbidden",
      "admin_required",
      "This action requires the API key owner to be an Admin",
    );
  }

  const previousUse = record.data.lastUsedAt;
  const shouldRecordUse = !previousUse || !isSameUtcMinute(previousUse, nowIso);
  if (shouldRecordUse) {
    await apiKeyRepository.patch(record.data.id, { lastUsedAt: nowIso });
  }

  const apiKey = toPublicApiKey({
    id: record.data.id,
    type: "apiKey",
    label: record.data.label,
    memberId: record.data.memberId,
    scope: record.data.scope,
    secretHash: record.data.secretHash,
    prefix: record.data.prefix,
    createdAt: record.data.createdAt,
    expiresAt: record.data.expiresAt,
    lastUsedAt: shouldRecordUse ? nowIso : previousUse,
  });

  return { ok: true, apiKey, memberId: record.data.memberId };
}
