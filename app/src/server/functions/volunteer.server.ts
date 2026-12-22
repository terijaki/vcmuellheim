/**
 * Volunteer Event Planner server-only implementation.
 *
 * Import protection (`.server.ts` suffix) keeps this module out of client bundles.
 * Server function wrappers live in `volunteer.ts`; tests import helpers from here.
 */

import dayjs from "dayjs";
import { z } from "zod";
import * as Sentry from "@sentry/tanstackstart-react";
import {
  volunteerEventRepository,
  volunteerSignupRepository,
  volunteerTokenRepository,
} from "@/lib/db/repositories/content-entities-repository";
import {
  volunteerEventSchema,
  volunteerEventWritableSchema,
  volunteerSignupDataSchema,
  volunteerSignupSchema,
  volunteerTokenSchema,
} from "@/lib/db/schemas";
import type {
  VolunteerEventWritableInput,
  VolunteerShiftInput,
} from "@/lib/db/schemas";
import { withTimestamps } from "../dynamo";
import { parseServerArray, parseServerData } from "../schema-parse";
import {
  sendBulkVolunteerEmail,
  sendVolunteerCancellationEmail,
  sendVolunteerConfirmationEmail,
  sendVolunteerConfirmedDuplicateEmail,
  sendVolunteerOrganizerCancellationNotificationEmail,
  sendVolunteerOrganizerNotificationEmail,
  sendVolunteerReceiptEmail,
} from "./volunteer-email.server";
import type { VolunteerEvent, VolunteerSignup } from "@/lib/db/types";

// 72 hours in seconds
const TOKEN_TTL_SECONDS = 72 * 60 * 60;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Retrieve all signups for an event from GSI6. */
async function getSignupsForEvent(eventId: string): Promise<VolunteerSignup[]> {
  const signups = await volunteerSignupRepository.listByEvent(eventId);
  return parseServerArray(
    volunteerSignupSchema,
    signups,
    "Failed to parse signup list",
  );
}

/** Find an existing signup by email + eventId + shiftId (in-memory filter). */
async function findExistingSignup(
  email: string,
  eventId: string,
  shiftId: string,
): Promise<VolunteerSignup | undefined> {
  const signups = await getSignupsForEvent(eventId);
  const matches = signups
    .filter(
      (s) =>
        s.email.toLowerCase() === email.toLowerCase() && s.shiftId === shiftId,
    )
    .sort(
      (a, b) => dayjs(b.createdAt).valueOf() - dayjs(a.createdAt).valueOf(),
    );

  return (
    matches.find((s) => s.status === "confirmed") ??
    matches.find((s) => s.status === "pending")
  );
}

function normalizeSignupPatchData(
  data: z.infer<typeof volunteerSignupDataSchema>,
) {
  return {
    firstName: data.firstName,
    lastName: data.lastName,
    preferredRoleIds: data.preferredRoleIds,
    association: data.association,
    dateOfBirth: data.dateOfBirth,
    mobilePhone: data.mobilePhone,
    emergencyContact: data.emergencyContact,
    note: data.note,
    tShirtSize: data.tShirtSize,
    updatedAt: new Date().toISOString(),
  };
}

type CancellationSource = "volunteer" | "admin";

async function cancelSignupAndNotify(opts: {
  signup: VolunteerSignup;
  event: VolunteerEvent;
  source: CancellationSource;
}): Promise<VolunteerSignup> {
  const { signup, event, source } = opts;

  const canceledSignupRaw = await volunteerSignupRepository.update(
    signup.id,
    {
      status: "canceled",
      updatedAt: new Date().toISOString(),
    },
    ["assignedRoleId"],
  );
  if (!canceledSignupRaw) {
    throw new Error("Signup not found after cancellation");
  }

  const canceledSignup = parseServerData(
    volunteerSignupSchema,
    canceledSignupRaw,
    "Failed to parse canceled signup",
  );
  const organizerCancellationSignup = {
    ...canceledSignup,
    assignedRoleId: signup.assignedRoleId, // Preserve assignedRoleId for organizer notification, even though it's removed in DB
  };

  await Promise.all([
    sendVolunteerCancellationEmail({ signup: canceledSignup, event }),
    sendVolunteerOrganizerCancellationNotificationEmail({
      signup: organizerCancellationSignup,
      event,
      canceledBy: source,
    }),
  ]);

  return canceledSignup;
}

// ---------------------------------------------------------------------------
// Public — Event view
// ---------------------------------------------------------------------------

export type PublicSignupSummary = {
  /** "FirstName L." */
  displayName: string;
  shiftId: string;
  /** roleId explicitly assigned by admin; null means benched (confirmed but awaiting assignment) */
  roleId: string | null;
};

export type PublicVolunteerEventData = VolunteerEvent & {
  /** signupCounts[shiftId][roleId] = number of confirmed signups */
  signupCounts: Record<string, Record<string, number>>;
  confirmedHelpers: PublicSignupSummary[];
};

export async function getPublicVolunteerEvent(data: {
  id: string;
}): Promise<PublicVolunteerEventData> {
  const eventData = await volunteerEventRepository.getById(data.id);
  if (!eventData) throw new Error("Event not found");
  const event = parseServerData(
    volunteerEventSchema,
    eventData,
    "Failed to parse event",
  ) satisfies VolunteerEvent;

  // Archived events are hidden from public view
  if (event.archivedAt) throw new Error("Event not found");

  // Filter out archived shifts before returning
  const activeShifts = event.shifts.filter((s) => !s.archivedAt);

  const signupsForEvent = await volunteerSignupRepository.listByEvent(data.id);
  const allSignups = parseServerArray(
    volunteerSignupSchema,
    signupsForEvent,
    "Failed to parse signups",
  );

  // Build signup counts per shift per role (confirmed only)
  const signupCounts: Record<string, Record<string, number>> = {};
  const confirmedHelpers: PublicSignupSummary[] = [];

  for (const signup of allSignups) {
    if (signup.status === "confirmed") {
      // Signup counts — only count explicitly assigned roles (no fallback to preferred)
      // Signups without an assignedRoleId are "benched": confirmed but not yet placed.
      if (signup.assignedRoleId) {
        if (!signupCounts[signup.shiftId]) signupCounts[signup.shiftId] = {};
        signupCounts[signup.shiftId][signup.assignedRoleId] =
          (signupCounts[signup.shiftId][signup.assignedRoleId] ?? 0) + 1;
      }

      // "Erika M." display name; roleId null = benched
      const lastInitial = signup.lastName.charAt(0).toUpperCase();
      confirmedHelpers.push({
        displayName: `${signup.firstName} ${lastInitial}.`,
        shiftId: signup.shiftId,
        roleId: signup.assignedRoleId ?? null,
      });
    }
  }

  return { ...event, shifts: activeShifts, signupCounts, confirmedHelpers };
}

// ---------------------------------------------------------------------------
// Public — Signup submission
// ---------------------------------------------------------------------------

export async function createVolunteerSignup(
  data: z.infer<typeof volunteerSignupDataSchema>,
) {
  // Check that the shift's startDate is in the future
  const eventData = await volunteerEventRepository.getById(data.eventId);
  if (!eventData) throw new Error("Event not found");
  const event = parseServerData(
    volunteerEventSchema,
    eventData,
    "Failed to parse event",
  ) satisfies VolunteerEvent;

  const shift = event.shifts.find((s) => s.id === data.shiftId);
  if (!shift) throw new Error("Shift not found");
  if (shift.archivedAt)
    throw new Error("Diese Schicht ist nicht mehr verfügbar");
  if (new Date(shift.startDate) <= new Date())
    throw new Error("This shift has already started");

  // Validate preferred roles belong to the shift and enforce minimum age requirements
  const ageAtShift = dayjs(shift.startDate).diff(
    dayjs(data.dateOfBirth),
    "year",
  );
  for (const roleId of data.preferredRoleIds) {
    const role = shift.roles.find((r) => r.id === roleId);
    if (!role) {
      throw new Error("Ungültige bevorzugte Aufgabe für diese Schicht");
    }
    if (role.minAge !== undefined && ageAtShift < role.minAge) {
      throw new Error(
        `Du erfüllst nicht das Mindestalter für die Aufgabe: ${role.label}`,
      );
    }
  }

  // Emergency contact is required for minors (under 18 at shift start)
  if (ageAtShift < 18 && !data.emergencyContact) {
    throw new Error(
      "Für Minderjährige ist eine Notfall-Kontaktnummer erforderlich",
    );
  }

  if (event.askForTShirtSize) {
    if (!data.tShirtSize) {
      throw new Error("Bitte wähle eine T-Shirt-Größe");
    }
  } else if (data.tShirtSize) {
    throw new Error("Für diese Veranstaltung wird keine T-Shirt-Größe erfasst");
  }

  if (event.askForAssociation) {
    if (!data.association) {
      throw new Error("Bitte gib deine Vereinszugehörigkeit an");
    }
  } else if (data.association) {
    throw new Error(
      "Für diese Veranstaltung wird keine Vereinszugehörigkeit erfasst",
    );
  }

  const existing = await findExistingSignup(
    data.email,
    data.eventId,
    data.shiftId,
  );

  if (existing?.status === "confirmed") {
    await sendVolunteerConfirmedDuplicateEmail({
      toEmail: data.email,
      firstName: data.firstName,
      event,
      shiftId: data.shiftId,
    });
    return { success: true };
  }

  if (existing?.status === "pending") {
    await volunteerSignupRepository.update(
      existing.id,
      { ...normalizeSignupPatchData(data), status: "pending" as const },
      ["assignedRoleId"],
    );
  } else {
    const signup = withTimestamps({
      ...data,
      id: crypto.randomUUID(),
      type: "volunteerSignup" as const,
      status: "pending" as const,
    });
    await volunteerSignupRepository.create(signup);
  }

  // Create token for new and pending-duplicate submissions.
  const tokenId = crypto.randomUUID();
  const ttl = Math.floor(Date.now() / 1000) + TOKEN_TTL_SECONDS;
  const token = {
    id: tokenId,
    type: "volunteerToken" as const,
    eventId: data.eventId,
    signupData: data,
    ttl,
    createdAt: new Date().toISOString(),
  };
  await volunteerTokenRepository.create(token);

  // Send confirmation email
  await sendVolunteerConfirmationEmail({
    toEmail: data.email,
    firstName: data.firstName,
    event,
    shiftId: data.shiftId,
    tokenId,
  });

  return { success: true };
}

// ---------------------------------------------------------------------------
// Public — Token verification
// ---------------------------------------------------------------------------

export async function verifyVolunteerToken(data: { tokenId: string }) {
  const tokenData = await volunteerTokenRepository.getById(data.tokenId);
  if (!tokenData) {
    console.warn("[verifyVolunteerToken] Token not found:", data.tokenId);
    return { success: false, shiftId: null };
  }

  const token = parseServerData(
    volunteerTokenSchema,
    tokenData,
    "Failed to parse token",
  );

  // Check TTL manually (DDB may not have removed it yet in fast tests)
  const nowSeconds = Math.floor(Date.now() / 1000);
  if (token.ttl < nowSeconds) {
    console.warn("[verifyVolunteerToken] Token expired:", data.tokenId);
    return { success: false, shiftId: null };
  }

  const signupData = token.signupData;

  // Fetch event
  const eventData = await volunteerEventRepository.getById(signupData.eventId);
  if (!eventData) throw new Error("Event not found");
  const event = parseServerData(
    volunteerEventSchema,
    eventData,
    "Failed to parse event",
  ) satisfies VolunteerEvent;

  const allSignupsForEvent = await getSignupsForEvent(signupData.eventId);
  const matchingSignups = allSignupsForEvent
    .filter(
      (s) =>
        s.email.toLowerCase() === signupData.email.toLowerCase() &&
        s.shiftId === signupData.shiftId,
    )
    .sort(
      (a, b) => dayjs(b.createdAt).valueOf() - dayjs(a.createdAt).valueOf(),
    );

  const confirmedSignup = matchingSignups.find((s) => s.status === "confirmed");
  if (confirmedSignup) {
    await volunteerTokenRepository.delete(data.tokenId);
    return { success: true, shiftId: confirmedSignup.shiftId };
  }

  const pendingSignup = matchingSignups.find((s) => s.status === "pending");
  const hasCanceledOnly = matchingSignups.length > 0 && !pendingSignup;
  if (hasCanceledOnly) {
    await volunteerTokenRepository.delete(data.tokenId);
    return { success: false, shiftId: null };
  }

  if (!pendingSignup) {
    await volunteerTokenRepository.delete(data.tokenId);
    return { success: false, shiftId: null };
  }

  const shouldSendOrganizerNotification = true;
  const effectiveSignupData = {
    firstName: pendingSignup.firstName,
    lastName: pendingSignup.lastName,
    email: pendingSignup.email,
    dateOfBirth: pendingSignup.dateOfBirth,
    preferredRoleIds: pendingSignup.preferredRoleIds,
    association: pendingSignup.association,
    mobilePhone: pendingSignup.mobilePhone,
    emergencyContact: pendingSignup.emergencyContact,
    note: pendingSignup.note,
    tShirtSize: pendingSignup.tShirtSize,
    eventId: pendingSignup.eventId,
    shiftId: pendingSignup.shiftId,
  };

  let signup: VolunteerSignup;
  // Confirm existing pending record using its latest data.
  const confirmedRaw = await volunteerSignupRepository.update(
    pendingSignup.id,
    {
      ...normalizeSignupPatchData(effectiveSignupData),
      status: "confirmed",
    },
  );
  if (!confirmedRaw) throw new Error("Signup not found after update");
  signup = parseServerData(
    volunteerSignupSchema,
    confirmedRaw,
    "Failed to parse signup",
  );

  // Auto-assign to first preferred role with available capacity
  const shift = event.shifts.find((s) => s.id === effectiveSignupData.shiftId);
  if (shift && shift.roles.length > 0) {
    // Build a count of confirmed+assigned signups for this shift (excluding the one just confirmed)
    const currentSignupsForEvent = allSignupsForEvent.map((s) =>
      s.id === signup.id ? signup : s,
    );
    const roleCountMap: Record<string, number> = {};
    for (const s of currentSignupsForEvent) {
      if (
        s.status === "confirmed" &&
        s.assignedRoleId &&
        s.shiftId === effectiveSignupData.shiftId &&
        s.id !== signup.id
      ) {
        roleCountMap[s.assignedRoleId] =
          (roleCountMap[s.assignedRoleId] ?? 0) + 1;
      }
    }
    const userAgeAtShift = dayjs(shift.startDate).diff(
      dayjs(effectiveSignupData.dateOfBirth),
      "year",
    );
    const availableRole = effectiveSignupData.preferredRoleIds
      .map((rid) => shift.roles.find((r) => r.id === rid))
      .find(
        (role) =>
          role !== undefined &&
          (role.maxCapacity === undefined ||
            (roleCountMap[role.id] ?? 0) < role.maxCapacity) &&
          (role.minAge === undefined || userAgeAtShift >= role.minAge),
      );
    if (availableRole) {
      await volunteerSignupRepository.update(signup.id, {
        assignedRoleId: availableRole.id,
        updatedAt: new Date().toISOString(),
      });
      signup = { ...signup, assignedRoleId: availableRole.id };
    }
  }

  // Delete token before sending email — a second concurrent call will fail at token lookup
  await volunteerTokenRepository.delete(data.tokenId);

  if (shouldSendOrganizerNotification) {
    try {
      await sendVolunteerOrganizerNotificationEmail({ signup, event });
    } catch (error) {
      const errorContext = {
        tokenId: data.tokenId,
        eventId: event.id,
        signupId: signup.id,
        volunteerEmail: signup.email,
        shiftId: signup.shiftId,
        assignedRoleId: signup.assignedRoleId ?? null,
      };
      Sentry.captureException(error, {
        contexts: {
          organizer_notification: errorContext,
        },
      });
      console.error(
        "[verifyVolunteerToken] Failed to send organizer notification",
        {
          ...errorContext,
          error: error instanceof Error ? error.message : String(error),
        },
      );
    }
  }

  // Send receipt email with .ics
  await sendVolunteerReceiptEmail({ signup, event });

  return { success: true, shiftId: signup.shiftId };
}

// ---------------------------------------------------------------------------
// Admin — Force-confirm
// ---------------------------------------------------------------------------

/** Force-confirm a pending signup (skip email verification). */
export async function confirmVolunteerSignup(data: { id: string }) {
  const existingSignup = await volunteerSignupRepository.getById(data.id);
  if (!existingSignup) throw new Error("Signup not found");
  const parsedExisting = parseServerData(
    volunteerSignupSchema,
    existingSignup,
    "Failed to parse signup",
  ) satisfies VolunteerSignup;
  if (parsedExisting.status === "canceled") {
    throw new Error("Canceled signup cannot be confirmed");
  }
  await volunteerSignupRepository.update(data.id, {
    status: "confirmed",
    updatedAt: new Date().toISOString(),
  });
  const refreshedSignup = await volunteerSignupRepository.getById(data.id);
  if (!refreshedSignup) throw new Error("Signup not found");
  return parseServerData(
    volunteerSignupSchema,
    refreshedSignup,
    "Failed to parse signup",
  );
}

export async function cancelVolunteerSignupByAdmin(data: { id: string }) {
  const existingSignup = await volunteerSignupRepository.getById(data.id);
  if (!existingSignup) throw new Error("Signup not found");

  const signup = parseServerData(
    volunteerSignupSchema,
    existingSignup,
    "Failed to parse signup",
  ) satisfies VolunteerSignup;

  if (signup.status === "canceled") {
    return signup;
  }

  const eventData = await volunteerEventRepository.getById(signup.eventId);
  if (!eventData) throw new Error("Event not found");
  const event = parseServerData(
    volunteerEventSchema,
    eventData,
    "Failed to parse event",
  ) satisfies VolunteerEvent;

  return cancelSignupAndNotify({ signup, event, source: "admin" });
}

export async function cancelVolunteerSignupByVolunteer(data: {
  id: string;
  email: string;
}): Promise<{
  success: boolean;
  code: "ok" | "invalid" | "already_canceled" | "shift_started";
}> {
  const existingSignup = await volunteerSignupRepository.getById(data.id);
  if (!existingSignup) {
    return { success: false, code: "invalid" };
  }

  const signup = parseServerData(
    volunteerSignupSchema,
    existingSignup,
    "Failed to parse signup",
  ) satisfies VolunteerSignup;

  if (signup.email.toLowerCase() !== data.email.toLowerCase()) {
    return { success: false, code: "invalid" };
  }

  if (signup.status === "canceled") {
    return { success: false, code: "already_canceled" };
  }

  if (signup.status !== "confirmed") {
    return { success: false, code: "invalid" };
  }

  const eventData = await volunteerEventRepository.getById(signup.eventId);
  if (!eventData) {
    return { success: false, code: "invalid" };
  }
  const event = parseServerData(
    volunteerEventSchema,
    eventData,
    "Failed to parse event",
  ) satisfies VolunteerEvent;
  const shift = event.shifts.find((s) => s.id === signup.shiftId);
  if (!shift) {
    return { success: false, code: "invalid" };
  }

  if (new Date(shift.startDate) <= new Date()) {
    return { success: false, code: "shift_started" };
  }

  await cancelSignupAndNotify({ signup, event, source: "volunteer" });
  return { success: true, code: "ok" };
}

// ---------------------------------------------------------------------------
// Admin — Bulk email
// ---------------------------------------------------------------------------

export type BulkEmailFilters = {
  shiftIds?: string[];
  roleIds?: string[];
  minDateOfBirth?: string;
  maxDateOfBirth?: string;
};

export type BulkEmailResult = {
  sent: number;
  failed: { email: string; error: string }[];
};

/** Send a bulk email to confirmed signups of an event, with optional filters and deduplication. */
export async function sendBulkVolunteerEventEmail(data: {
  eventId: string;
  subject: string;
  htmlBody: string;
  filters?: BulkEmailFilters;
}): Promise<BulkEmailResult> {
  const { eventId, subject, htmlBody, filters } = data;

  const eventData = await volunteerEventRepository.getById(eventId);
  if (!eventData) throw new Error("Event not found");
  const event = parseServerData(
    volunteerEventSchema,
    eventData,
    "Failed to parse event",
  );

  const signupsListed = await volunteerSignupRepository.listByEvent(eventId);
  const allSignups = parseServerArray(
    volunteerSignupSchema,
    signupsListed,
    "Failed to parse signups",
  );

  // Only confirmed signups
  let filtered = allSignups.filter((s) => s.status === "confirmed");

  // Filter by shiftIds
  if (filters?.shiftIds && filters.shiftIds.length > 0) {
    filtered = filtered.filter((s) => filters.shiftIds!.includes(s.shiftId));
  }

  // Filter by assignedRoleIds
  if (filters?.roleIds && filters.roleIds.length > 0) {
    filtered = filtered.filter(
      (s) => s.assignedRoleId && filters.roleIds!.includes(s.assignedRoleId),
    );
  }

  // Filter by date of birth range (minDateOfBirth = oldest allowed DOB, i.e. born on or after)
  if (filters?.minDateOfBirth) {
    filtered = filtered.filter((s) => s.dateOfBirth >= filters.minDateOfBirth!);
  }
  if (filters?.maxDateOfBirth) {
    filtered = filtered.filter((s) => s.dateOfBirth <= filters.maxDateOfBirth!);
  }

  // Deduplicate by email (case-insensitive, keep first)
  const seen = new Set<string>();
  const recipients: string[] = [];

  const normalizedOrganizerEmail = event.organizerEmail.toLowerCase();
  if (!seen.has(normalizedOrganizerEmail)) {
    seen.add(normalizedOrganizerEmail);
    recipients.push(event.organizerEmail);
  }

  for (const signup of filtered) {
    const normalizedEmail = signup.email.toLowerCase();
    if (!seen.has(normalizedEmail)) {
      seen.add(normalizedEmail);
      recipients.push(signup.email);
    }
  }

  let sent = 0;
  const failed: { email: string; error: string }[] = [];

  for (const recipientEmail of recipients) {
    try {
      await sendBulkVolunteerEmail({
        toEmail: recipientEmail,
        subject,
        htmlBody,
        organizerEmail: event.organizerEmail,
      });
      sent++;
    } catch (err) {
      failed.push({
        email: recipientEmail,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  return { sent, failed };
}

// ---------------------------------------------------------------------------
// Admin — Events CRUD
// ---------------------------------------------------------------------------

const volunteerRoleCreateSchema = z
  .object({
    id: z.uuid().optional(),
    label: z.string().min(1).max(100),
    description: z.string().max(500).optional(),
    minCapacity: z.number().int().min(0),
    maxCapacity: z.number().int().min(1).optional(),
    minAge: z.number().int().min(0).max(120).optional(),
  })
  .refine(
    (r) => r.maxCapacity === undefined || r.maxCapacity >= r.minCapacity,
    {
      message: "maxCapacity muss größer oder gleich minCapacity sein",
    },
  );

const volunteerShiftWithOptionalIdsSchema = z.object({
  id: z.uuid().optional(),
  label: z.string().min(1).max(200),
  startDate: z.iso.datetime(),
  endDate: z.iso.datetime().optional(),
  archivedAt: z.iso.datetime().optional(),
  roles: z.array(volunteerRoleCreateSchema),
});

const volunteerEventCreateBodySchema = volunteerEventWritableSchema
  .omit({ shifts: true })
  .extend({
    shifts: z.array(volunteerShiftWithOptionalIdsSchema),
  });

export type VolunteerEventCreateBody = z.infer<
  typeof volunteerEventCreateBodySchema
>;

export type VolunteerEventRegistrationPolicy = "clearAssignedRole" | "reject";

export type UpdateVolunteerEventOptions = {
  registrationPolicy?: VolunteerEventRegistrationPolicy;
};

export class VolunteerEventUpdateConflictError extends Error {
  readonly shiftIds: string[];
  readonly roleIds: string[];

  constructor(
    message: string,
    options: { shiftIds?: string[]; roleIds?: string[] },
  ) {
    super(message);
    this.name = "VolunteerEventUpdateConflictError";
    this.shiftIds = options.shiftIds ?? [];
    this.roleIds = options.roleIds ?? [];
  }
}

export class VolunteerEventUpdateInvalidIdsError extends Error {
  readonly details: { path: string; message: string }[];

  constructor(details: { path: string; message: string }[]) {
    super("Invalid shift or role ids");
    this.name = "VolunteerEventUpdateInvalidIdsError";
    this.details = details;
  }
}

export function prepareVolunteerEventCreateInput(
  body: VolunteerEventCreateBody,
): VolunteerEventWritableInput {
  return {
    ...body,
    type: "volunteerEvent",
    shifts: body.shifts.map((shift) => {
      const { id: _shiftId, roles, ...shiftRest } = shift;
      return {
        ...shiftRest,
        id: crypto.randomUUID(),
        roles: roles.map((role) => {
          const { id: _roleId, ...roleRest } = role;
          return {
            ...roleRest,
            id: crypto.randomUUID(),
          };
        }),
      };
    }),
  };
}

export function normalizeVolunteerEventShiftsForUpdate(
  shifts: VolunteerEventCreateBody["shifts"],
): VolunteerShiftInput[] {
  return shifts.map((shift) => ({
    ...shift,
    id: shift.id ?? crypto.randomUUID(),
    roles: shift.roles.map((role) => ({
      ...role,
      id: role.id ?? crypto.randomUUID(),
    })),
  }));
}

export function validateVolunteerEventShiftIdsForUpdate(
  currentEvent: z.infer<typeof volunteerEventSchema>,
  shifts: VolunteerEventCreateBody["shifts"],
): void {
  const details: { path: string; message: string }[] = [];
  const eventShiftIds = new Set(currentEvent.shifts.map((s) => s.id));
  const shiftToRoleIds = new Map<string, Set<string>>();
  for (const shift of currentEvent.shifts) {
    shiftToRoleIds.set(shift.id, new Set(shift.roles.map((r) => r.id)));
  }
  const allEventRoleIds = new Set(
    currentEvent.shifts.flatMap((s) => s.roles.map((r) => r.id)),
  );

  const seenShiftIds = new Set<string>();
  const seenRoleIds = new Set<string>();

  for (let shiftIndex = 0; shiftIndex < shifts.length; shiftIndex++) {
    const shift = shifts[shiftIndex];
    if (shift.id) {
      if (seenShiftIds.has(shift.id)) {
        details.push({
          path: `shifts.${shiftIndex}.id`,
          message: `Duplicate shift id: ${shift.id}`,
        });
      }
      seenShiftIds.add(shift.id);
      if (!eventShiftIds.has(shift.id)) {
        details.push({
          path: `shifts.${shiftIndex}.id`,
          message: `Unknown shift id: ${shift.id}`,
        });
      }
    }

    for (let roleIndex = 0; roleIndex < shift.roles.length; roleIndex++) {
      const role = shift.roles[roleIndex];
      if (!role.id) continue;

      if (seenRoleIds.has(role.id)) {
        details.push({
          path: `shifts.${shiftIndex}.roles.${roleIndex}.id`,
          message: `Duplicate role id: ${role.id}`,
        });
      }
      seenRoleIds.add(role.id);

      if (!allEventRoleIds.has(role.id)) {
        details.push({
          path: `shifts.${shiftIndex}.roles.${roleIndex}.id`,
          message: `Unknown role id: ${role.id}`,
        });
        continue;
      }

      if (!shift.id) {
        details.push({
          path: `shifts.${shiftIndex}.roles.${roleIndex}.id`,
          message: `Existing role id requires the parent shift id`,
        });
        continue;
      }

      const rolesOnShift = shiftToRoleIds.get(shift.id);
      if (rolesOnShift && !rolesOnShift.has(role.id)) {
        details.push({
          path: `shifts.${shiftIndex}.roles.${roleIndex}.id`,
          message: `Role id ${role.id} does not belong to shift ${shift.id}`,
        });
      }
    }
  }

  if (details.length > 0) {
    throw new VolunteerEventUpdateInvalidIdsError(details);
  }
}

export function parseVolunteerEventCreateBody(raw: unknown) {
  return volunteerEventCreateBodySchema.safeParse(raw);
}

export function parseVolunteerEventUpdateBody(raw: unknown) {
  return volunteerEventWritableSchema
    .omit({ type: true })
    .partial()
    .extend({
      shifts: z.array(volunteerShiftWithOptionalIdsSchema).optional(),
    })
    .refine((value) => Object.keys(value).length > 0, {
      message: "At least one field is required",
    })
    .safeParse(raw);
}

async function clearAssignedRolesForDeletedRoles(
  eventId: string,
  deletedRoleIds: Set<string>,
): Promise<void> {
  const signupsForEvent = await volunteerSignupRepository.listByEvent(eventId);
  const affectedSignups = signupsForEvent.filter(
    (s) => s.assignedRoleId && deletedRoleIds.has(s.assignedRoleId),
  );
  await Promise.all(
    affectedSignups.map((s) =>
      volunteerSignupRepository.update(
        s.id,
        { updatedAt: new Date().toISOString() },
        ["assignedRoleId"],
      ),
    ),
  );
}

// Best-effort check-then-write: registrations may change between this check and the repository update.
async function assertVolunteerEventShiftUpdateAllowed(
  eventId: string,
  newShifts: VolunteerShiftInput[],
): Promise<void> {
  const currentEventRecord = await volunteerEventRepository.getById(eventId);
  if (!currentEventRecord) throw new Error("Volunteer event not found");

  const currentEvent = parseServerData(
    volunteerEventSchema,
    currentEventRecord,
    "Failed to parse volunteer event",
  );

  const oldShiftIds = new Set(currentEvent.shifts.map((s) => s.id));
  const newShiftIds = new Set(newShifts.map((s) => s.id));
  const deletedShiftIds = [...oldShiftIds].filter(
    (sid) => !newShiftIds.has(sid),
  );

  const oldRoleIds = new Set(
    currentEvent.shifts.flatMap((s) => s.roles.map((r) => r.id)),
  );
  const newRoleIds = new Set(
    newShifts.flatMap((s) => s.roles.map((r) => r.id)),
  );
  const deletedRoleIds = [...oldRoleIds].filter((rid) => !newRoleIds.has(rid));

  if (deletedShiftIds.length === 0 && deletedRoleIds.length === 0) return;

  const signupsForEvent = await volunteerSignupRepository.listByEvent(eventId);
  const activeSignups = signupsForEvent.filter((s) => s.status !== "canceled");

  const blockedShifts = new Set<string>();
  const blockedRoles = new Set<string>();

  for (const signup of activeSignups) {
    if (deletedShiftIds.includes(signup.shiftId)) {
      blockedShifts.add(signup.shiftId);
    }
    if (
      signup.assignedRoleId &&
      deletedRoleIds.includes(signup.assignedRoleId)
    ) {
      blockedRoles.add(signup.assignedRoleId);
    }
    for (const roleId of signup.preferredRoleIds) {
      if (deletedRoleIds.includes(roleId)) {
        blockedRoles.add(roleId);
      }
    }
  }

  if (blockedShifts.size > 0 || blockedRoles.size > 0) {
    throw new VolunteerEventUpdateConflictError(
      "Cannot remove shifts or roles that have active registrations",
      { shiftIds: [...blockedShifts], roleIds: [...blockedRoles] },
    );
  }
}

export async function handleListVolunteerEvents() {
  const events = await volunteerEventRepository.listAll();
  const items = parseServerArray(
    volunteerEventSchema,
    events,
    "Failed to parse volunteer event list",
  );
  return { items };
}

export async function handleGetVolunteerEvent(id: string) {
  const eventRecord = await volunteerEventRepository.getById(id);
  if (!eventRecord) throw new Error("Volunteer event not found");
  return parseServerData(
    volunteerEventSchema,
    eventRecord,
    "Failed to parse volunteer event",
  );
}

export async function handleCreateVolunteerEvent(
  data: VolunteerEventWritableInput,
) {
  const event = withTimestamps({ ...data, id: crypto.randomUUID() });
  await volunteerEventRepository.create(event);
  return event;
}

export async function handleUpdateVolunteerEvent(
  id: string,
  updates: Partial<VolunteerEventWritableInput>,
  options: UpdateVolunteerEventOptions = {},
) {
  const registrationPolicy = options.registrationPolicy ?? "clearAssignedRole";

  if (updates.shifts) {
    if (registrationPolicy === "reject") {
      await assertVolunteerEventShiftUpdateAllowed(id, updates.shifts);
    } else {
      const currentEventRecord = await volunteerEventRepository.getById(id);
      if (currentEventRecord) {
        const currentEvent = parseServerData(
          volunteerEventSchema,
          currentEventRecord,
          "Failed to parse volunteer event",
        );
        const oldRoleIds = new Set(
          currentEvent.shifts.flatMap((s) => s.roles.map((r) => r.id)),
        );
        const newRoleIds = new Set(
          updates.shifts.flatMap((s) => s.roles.map((r) => r.id)),
        );
        const deletedRoleIds = new Set(
          [...oldRoleIds].filter((rid) => !newRoleIds.has(rid)),
        );
        if (deletedRoleIds.size > 0) {
          await clearAssignedRolesForDeletedRoles(id, deletedRoleIds);
        }
      }
    }
  }

  const updated = await volunteerEventRepository.update(id, {
    ...updates,
    updatedAt: new Date().toISOString(),
  });
  if (!updated) throw new Error("Volunteer event not found");
  return parseServerData(
    volunteerEventSchema,
    updated,
    "Failed to parse volunteer event",
  );
}

export async function handleDeleteVolunteerEvent(id: string) {
  const signupsForDelete = await volunteerSignupRepository.listByEvent(id);
  if (signupsForDelete.length > 0) {
    throw new Error(
      "Cannot delete an event with existing signups. Archive it instead.",
    );
  }
  await volunteerEventRepository.delete(id);
  return { success: true as const };
}

export async function handleArchiveVolunteerEvent(id: string) {
  await volunteerEventRepository.update(id, {
    archivedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });
  return { success: true as const };
}

export async function handleRestoreVolunteerEvent(id: string) {
  const existing = await volunteerEventRepository.getById(id);
  if (!existing) throw new Error("Volunteer event not found");
  const { archivedAt: _removed, ...rest } = existing;
  await volunteerEventRepository.create({
    ...rest,
    updatedAt: new Date().toISOString(),
  });
  return { success: true as const };
}

export async function handleListVolunteerSignups(eventId: string) {
  const signups = await volunteerSignupRepository.listByEvent(eventId);
  const items = parseServerArray(
    volunteerSignupSchema,
    signups,
    "Failed to parse signup list",
  );
  return { items };
}

export async function handleUpdateVolunteerSignup(
  id: string,
  updates: { assignedRoleId?: string | null; shiftId?: string },
) {
  const existingSignupRecord = await volunteerSignupRepository.getById(id);
  if (!existingSignupRecord) throw new Error("Signup not found");
  const existingSignup = parseServerData(
    volunteerSignupSchema,
    existingSignupRecord,
    "Failed to parse signup",
  );
  if (existingSignup.status === "canceled") {
    throw new Error("Canceled signups cannot be modified");
  }

  const setFields: Record<string, unknown> = {
    updatedAt: new Date().toISOString(),
  };
  if (updates.shiftId !== undefined) setFields.shiftId = updates.shiftId;
  if (updates.assignedRoleId !== undefined && updates.assignedRoleId !== null) {
    setFields.assignedRoleId = updates.assignedRoleId;
  }

  const removeFields: string[] = [];
  if (updates.assignedRoleId === null) {
    removeFields.push("assignedRoleId");
  } else if (
    updates.shiftId !== undefined &&
    updates.assignedRoleId === undefined
  ) {
    removeFields.push("assignedRoleId");
  }

  const refreshedSignup = await volunteerSignupRepository.update(
    id,
    setFields,
    removeFields,
  );
  if (!refreshedSignup) throw new Error("Signup not found");
  return parseServerData(
    volunteerSignupSchema,
    refreshedSignup,
    "Failed to parse signup",
  );
}
