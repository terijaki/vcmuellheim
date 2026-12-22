import { SESv2Client } from "@aws-sdk/client-sesv2";
import { mockClient } from "aws-sdk-client-mock";
import { beforeEach, describe, expect, it, vi } from "bun:test";
import * as Sentry from "@sentry/tanstackstart-react";
import {
  sendBulkVolunteerEmail,
  sendVolunteerCancellationEmail,
  sendVolunteerConfirmationEmail,
  sendVolunteerConfirmedDuplicateEmail,
  sendVolunteerOrganizerCancellationNotificationEmail,
  sendVolunteerOrganizerNotificationEmail,
  sendVolunteerReceiptEmail,
} from "./volunteer-email.server";
import {
  cancelVolunteerSignupByAdmin,
  cancelVolunteerSignupByVolunteer,
  confirmVolunteerSignup,
  createVolunteerSignup,
  getPublicVolunteerEvent,
  handleUpdateVolunteerEvent,
  sendBulkVolunteerEventEmail,
  verifyVolunteerToken,
  VolunteerEventUpdateConflictError,
} from "./volunteer.server";

// ── Environment setup ────────────────────────────────────────────────────────
process.env.CONTENT_TABLE_NAME = "test-content-table";
process.env.APP_BASE_URL = "https://test.vcmuellheim.de";

// ── AWS SDK mocks ────────────────────────────────────────────────────────────
const sesMock = mockClient(SESv2Client);

// ── Content repository mock (vi.hoisted + vi.mock) ─────────────────────────────
const {
  mockEventGet,
  mockEventCreate,
  mockEventPatch,
  mockSignupQuery,
  mockSignupGet,
  mockSignupCreate,
  mockSignupPatch,
  mockSignupDelete,
  mockTokenGet,
  mockTokenCreate,
  mockTokenDelete,
} = vi.hoisted(() => ({
  mockEventGet: vi.fn(),
  mockEventCreate: vi.fn(),
  mockEventPatch: vi.fn(),
  mockSignupQuery: vi.fn(),
  mockSignupGet: vi.fn(),
  mockSignupCreate: vi.fn(),
  mockSignupPatch: vi.fn(),
  mockSignupDelete: vi.fn(),
  mockTokenGet: vi.fn(),
  mockTokenCreate: vi.fn(),
  mockTokenDelete: vi.fn(),
}));

vi.mock("@/lib/db/repositories/content-entities-repository", () => ({
  volunteerEventRepository: {
    getById: mockEventGet,
    create: mockEventCreate,
    update: mockEventPatch,
    listAll: vi.fn().mockResolvedValue([]),
    delete: vi.fn(),
  },
  volunteerSignupRepository: {
    getById: mockSignupGet,
    create: mockSignupCreate,
    update: mockSignupPatch,
    delete: mockSignupDelete,
    listByEvent: mockSignupQuery,
  },
  volunteerTokenRepository: {
    getById: mockTokenGet,
    create: mockTokenCreate,
    delete: mockTokenDelete,
  },
}));

vi.mock("./volunteer-email.server", () => ({
  sendVolunteerConfirmationEmail: vi.fn().mockResolvedValue(undefined),
  sendVolunteerConfirmedDuplicateEmail: vi.fn().mockResolvedValue(undefined),
  sendVolunteerReceiptEmail: vi.fn().mockResolvedValue(undefined),
  sendVolunteerOrganizerNotificationEmail: vi.fn().mockResolvedValue(undefined),
  sendVolunteerCancellationEmail: vi.fn().mockResolvedValue(undefined),
  sendVolunteerOrganizerCancellationNotificationEmail: vi
    .fn()
    .mockResolvedValue(undefined),
  sendBulkVolunteerEmail: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@sentry/tanstackstart-react", () => ({
  captureException: vi.fn(),
  wrapMiddlewaresWithSentry: (middlewares: Record<string, unknown>) =>
    Object.values(middlewares),
  sentryGlobalRequestMiddleware: { options: {} },
  sentryGlobalFunctionMiddleware: { options: {} },
}));

// ── Helpers ──────────────────────────────────────────────────────────────────

const futureDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
const pastDate = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
const roleId1 = "11111111-1111-4111-8111-111111111111";
const roleId2 = "22222222-2222-4222-8222-222222222222";
const shiftId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const eventId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

const organizerEmail = "veranstalter@example.com";

const mockEvent = {
  id: eventId,
  type: "volunteerEvent" as const,
  title: "Stadtfest 2025",
  organizerName: "Max Muster",
  organizerEmail,
  shifts: [
    {
      id: shiftId,
      label: "Aufbau",
      startDate: futureDate,
      roles: [
        { id: roleId1, label: "Theke", minCapacity: 1, maxCapacity: 3 },
        { id: roleId2, label: "Einlass", minCapacity: 1, maxCapacity: 2 },
      ],
    },
  ],
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

const signupData = {
  firstName: "Erika",
  lastName: "Musterfrau",
  email: "erika@example.com",
  dateOfBirth: "1990-01-15",
  preferredRoleIds: [roleId1, roleId2],
  eventId,
  shiftId,
};

function makeSignup(
  overrides: Partial<
    typeof signupData & {
      id: string;
      status: "pending" | "confirmed" | "canceled";
      assignedRoleId?: string;
      association?: string;
      tShirtSize?:
        | "128"
        | "140"
        | "152"
        | "164"
        | "XS"
        | "S"
        | "M"
        | "L"
        | "XL"
        | "XXL"
        | "3XL";
    }
  > = {},
) {
  return {
    id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
    type: "volunteerSignup" as const,
    status: "pending" as const,
    assignedRoleId: undefined,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...signupData,
    ...overrides,
  };
}

// ── Tests ────────────────────────────────────────────────────────────────────

describe("createVolunteerSignup", () => {
  beforeEach(() => {
    sesMock.reset();
    vi.clearAllMocks();
    mockEventGet.mockResolvedValue(mockEvent);
    mockSignupQuery.mockResolvedValue([]);
    mockSignupCreate.mockResolvedValue(makeSignup());
    mockSignupPatch.mockImplementation((_id, updates) =>
      makeSignup(updates as never),
    );
    mockTokenCreate.mockResolvedValue({});
  });

  it("creates a pending signup and token on first submission", async () => {
    await createVolunteerSignup(signupData);
    expect(mockSignupCreate).toHaveBeenCalledTimes(1);
    expect(mockTokenCreate).toHaveBeenCalledTimes(1);
    expect(vi.mocked(sendVolunteerConfirmationEmail)).toHaveBeenCalledTimes(1);
  });

  it("updates an existing pending signup on re-submission and keeps sending a token", async () => {
    // Existing signup for same email+shift
    mockSignupQuery.mockResolvedValue([makeSignup()]);

    await createVolunteerSignup(signupData);

    // Token created, pending signup updated, but no new signup record
    expect(mockTokenCreate).toHaveBeenCalledTimes(1);
    expect(mockSignupPatch).toHaveBeenCalledTimes(1);
    expect(mockSignupCreate).not.toHaveBeenCalled();
    // Confirmation email still sent
    expect(vi.mocked(sendVolunteerConfirmationEmail)).toHaveBeenCalledTimes(1);
    expect(
      vi.mocked(sendVolunteerConfirmedDuplicateEmail),
    ).not.toHaveBeenCalled();
  });

  it("does not create token or overwrite signup for confirmed duplicates", async () => {
    mockSignupQuery.mockResolvedValue([makeSignup({ status: "confirmed" })]);

    await createVolunteerSignup(signupData);

    expect(mockTokenCreate).not.toHaveBeenCalled();
    expect(mockSignupCreate).not.toHaveBeenCalled();
    expect(mockSignupPatch).not.toHaveBeenCalled();
    expect(vi.mocked(sendVolunteerConfirmationEmail)).not.toHaveBeenCalled();
    expect(
      vi.mocked(sendVolunteerConfirmedDuplicateEmail),
    ).toHaveBeenCalledTimes(1);
  });

  it("rejects signup for a past shift", async () => {
    const pastEvent = {
      ...mockEvent,
      shifts: [{ ...mockEvent.shifts[0], startDate: pastDate }],
    };
    mockEventGet.mockResolvedValue(pastEvent);

    await expect(createVolunteerSignup(signupData)).rejects.toThrow(
      "already started",
    );
    expect(mockSignupCreate).not.toHaveBeenCalled();
    expect(mockTokenCreate).not.toHaveBeenCalled();
  });

  it("rejects signup when a preferred role has minAge and user is too young", async () => {
    const restrictedEvent = {
      ...mockEvent,
      shifts: [
        {
          ...mockEvent.shifts[0],
          // shift starts in 1 week; signupData.dateOfBirth = "1990-01-15" so user is ~35 — fine
          // Use a 40-year minAge to trigger rejection
          roles: [
            {
              id: roleId1,
              label: "Theke",
              minCapacity: 1,
              maxCapacity: 3,
              minAge: 40,
            },
            { id: roleId2, label: "Einlass", minCapacity: 1, maxCapacity: 2 },
          ],
        },
      ],
    };
    mockEventGet.mockResolvedValue(restrictedEvent);

    // signupData selects roleId1 as first preference — fails minAge 40 for a ~35-year-old
    await expect(createVolunteerSignup(signupData)).rejects.toThrow(
      "Mindestalter",
    );
    expect(mockSignupCreate).not.toHaveBeenCalled();
    expect(mockTokenCreate).not.toHaveBeenCalled();
  });

  it("allows signup when user meets the minAge requirement", async () => {
    const restrictedEvent = {
      ...mockEvent,
      shifts: [
        {
          ...mockEvent.shifts[0],
          roles: [
            {
              id: roleId1,
              label: "Theke",
              minCapacity: 1,
              maxCapacity: 3,
              minAge: 18,
            },
            { id: roleId2, label: "Einlass", minCapacity: 1, maxCapacity: 2 },
          ],
        },
      ],
    };
    mockEventGet.mockResolvedValue(restrictedEvent);
    mockSignupCreate.mockResolvedValue(makeSignup());

    // signupData.dateOfBirth = "1990-01-15", ~35 years old — well above 18
    await createVolunteerSignup(signupData);
    expect(mockSignupCreate).toHaveBeenCalledTimes(1);
    expect(mockTokenCreate).toHaveBeenCalledTimes(1);
  });

  it("allows signup for a role with no minAge regardless of age", async () => {
    // roleId2 has no minAge — only roleId2 is selected
    const singleRoleData = { ...signupData, preferredRoleIds: [roleId2] };
    mockSignupCreate.mockResolvedValue(
      makeSignup({ preferredRoleIds: [roleId2] }),
    );

    await createVolunteerSignup(singleRoleData);
    expect(mockSignupCreate).toHaveBeenCalledTimes(1);
  });

  it("allows signup when shift has no roles and preferredRoleIds is empty", async () => {
    const rolelessEvent = {
      ...mockEvent,
      shifts: [{ ...mockEvent.shifts[0], roles: [] }],
    };
    mockEventGet.mockResolvedValue(rolelessEvent);

    const rolelessSignupData = { ...signupData, preferredRoleIds: [] };
    mockSignupCreate.mockResolvedValue(makeSignup({ preferredRoleIds: [] }));

    await createVolunteerSignup(rolelessSignupData);
    expect(mockSignupCreate).toHaveBeenCalledTimes(1);
    expect(mockTokenCreate).toHaveBeenCalledTimes(1);
  });

  it("rejects signup for a minor without emergency contact", async () => {
    const minorSignupData = { ...signupData, dateOfBirth: "2010-01-15" };
    await expect(createVolunteerSignup(minorSignupData)).rejects.toThrow(
      "Notfall-Kontaktnummer",
    );
    expect(mockSignupCreate).not.toHaveBeenCalled();
    expect(mockTokenCreate).not.toHaveBeenCalled();
  });

  it("allows signup for a minor with emergency contact provided", async () => {
    const minorSignupData = {
      ...signupData,
      dateOfBirth: "2010-01-15",
      emergencyContact: "0151 12345678",
    };
    mockSignupCreate.mockResolvedValue(makeSignup());

    await createVolunteerSignup(minorSignupData);
    expect(mockSignupCreate).toHaveBeenCalledTimes(1);
    expect(mockTokenCreate).toHaveBeenCalledTimes(1);
  });

  it("rejects signup without t-shirt size when the event asks for it", async () => {
    mockEventGet.mockResolvedValue({ ...mockEvent, askForTShirtSize: true });

    await expect(createVolunteerSignup(signupData)).rejects.toThrow(
      "T-Shirt-Größe",
    );
    expect(mockSignupCreate).not.toHaveBeenCalled();
    expect(mockTokenCreate).not.toHaveBeenCalled();
  });

  it("allows signup with a kids t-shirt size when the event asks for it", async () => {
    mockEventGet.mockResolvedValue({ ...mockEvent, askForTShirtSize: true });
    const withSize = { ...signupData, tShirtSize: "140" as const };
    mockSignupCreate.mockResolvedValue(makeSignup({ tShirtSize: "140" }));

    await createVolunteerSignup(withSize);
    expect(mockSignupCreate).toHaveBeenCalledTimes(1);
    expect(mockTokenCreate).toHaveBeenCalledTimes(1);
  });

  it("rejects t-shirt size when the event does not ask for it", async () => {
    await expect(
      createVolunteerSignup({ ...signupData, tShirtSize: "M" }),
    ).rejects.toThrow("keine T-Shirt-Größe");
    expect(mockSignupCreate).not.toHaveBeenCalled();
    expect(mockTokenCreate).not.toHaveBeenCalled();
  });

  it("rejects signup without association when the event asks for it", async () => {
    mockEventGet.mockResolvedValue({ ...mockEvent, askForAssociation: true });

    await expect(createVolunteerSignup(signupData)).rejects.toThrow(
      "Vereinszugehörigkeit",
    );
    expect(mockSignupCreate).not.toHaveBeenCalled();
    expect(mockTokenCreate).not.toHaveBeenCalled();
  });

  it("allows signup with association when the event asks for it", async () => {
    mockEventGet.mockResolvedValue({ ...mockEvent, askForAssociation: true });
    const withAssociation = { ...signupData, association: "Mitglied" };
    mockSignupCreate.mockResolvedValue(makeSignup({ association: "Mitglied" }));

    await createVolunteerSignup(withAssociation);
    expect(mockSignupCreate).toHaveBeenCalledTimes(1);
    expect(mockTokenCreate).toHaveBeenCalledTimes(1);
  });

  it("rejects association when the event does not ask for it", async () => {
    await expect(
      createVolunteerSignup({ ...signupData, association: "Mitglied" }),
    ).rejects.toThrow("keine Vereinszugehörigkeit");
    expect(mockSignupCreate).not.toHaveBeenCalled();
    expect(mockTokenCreate).not.toHaveBeenCalled();
  });
});

describe("verifyVolunteerToken", () => {
  const tokenId = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
  const validTtl = Math.floor(Date.now() / 1000) + 3600;
  const expiredTtl = Math.floor(Date.now() / 1000) - 1;

  const mockToken = {
    id: tokenId,
    type: "volunteerToken" as const,
    eventId,
    signupData,
    ttl: validTtl,
    createdAt: new Date().toISOString(),
  };

  beforeEach(() => {
    sesMock.reset();
    vi.clearAllMocks();
    mockTokenGet.mockResolvedValue(mockToken);
    mockEventGet.mockResolvedValue(mockEvent);
    mockSignupQuery.mockResolvedValue([makeSignup()]); // existing pending signup
    mockSignupCreate.mockResolvedValue(makeSignup({ status: "confirmed" }));
    mockSignupPatch.mockResolvedValue(makeSignup({ status: "confirmed" }));
    mockTokenDelete.mockResolvedValue(undefined);
    mockSignupGet.mockResolvedValue(makeSignup({ status: "confirmed" }));
  });

  it("confirms an existing pending signup, deletes token, sends receipt", async () => {
    const result = await verifyVolunteerToken({ tokenId });

    expect(result.success).toBe(true);
    expect(mockSignupCreate).not.toHaveBeenCalled();
    expect(mockSignupPatch).toHaveBeenCalled();
    expect(mockTokenDelete).toHaveBeenCalledTimes(1);
    expect(vi.mocked(sendVolunteerReceiptEmail)).toHaveBeenCalledTimes(1);
  });

  it("upserts existing pending signup to confirmed on token verification", async () => {
    mockSignupQuery.mockResolvedValue([makeSignup()]); // existing pending

    await verifyVolunteerToken({ tokenId });

    // At least once for the upsert; auto-assign may add another patch
    expect(mockSignupPatch).toHaveBeenCalled();
    expect(mockSignupCreate).not.toHaveBeenCalled();
    expect(mockTokenDelete).toHaveBeenCalledTimes(1);
    expect(vi.mocked(sendVolunteerReceiptEmail)).toHaveBeenCalledTimes(1);
  });

  it("auto-assigns to first preferred role with available capacity on confirmation", async () => {
    // Pending signup exists and gets confirmed; no competition for roles
    mockSignupQuery.mockResolvedValue([makeSignup()]);

    const result = await verifyVolunteerToken({ tokenId });

    expect(result.success).toBe(true);
    // One patch confirms pending signup, second patch performs auto-assignment.
    expect(mockSignupPatch).toHaveBeenCalledTimes(2);
    expect(
      vi.mocked(sendVolunteerOrganizerNotificationEmail),
    ).toHaveBeenCalledWith(
      expect.objectContaining({
        event: mockEvent,
        signup: expect.objectContaining({
          email: signupData.email,
          assignedRoleId: roleId1,
        }),
      }),
    );
  });

  it("skips a full role and auto-assigns to the next available preferred role", async () => {
    // roleId1 is already at maxCapacity (3); roleId2 still has room (maxCapacity 2)
    const fullRoleSignups = [
      makeSignup({
        id: "ff111111-1111-4111-8111-111111111111",
        status: "confirmed",
        assignedRoleId: roleId1,
        email: "full-role-a@example.com",
      }),
      makeSignup({
        id: "ff222222-2222-4222-8222-222222222222",
        status: "confirmed",
        assignedRoleId: roleId1,
        email: "full-role-b@example.com",
      }),
      makeSignup({
        id: "ff333333-3333-4333-8333-333333333333",
        status: "confirmed",
        assignedRoleId: roleId1,
        email: "full-role-c@example.com",
      }),
    ];
    mockSignupQuery.mockResolvedValue([makeSignup(), ...fullRoleSignups]);

    const result = await verifyVolunteerToken({ tokenId });

    expect(result.success).toBe(true);
    // One patch confirms pending signup, second patch performs auto-assignment.
    expect(mockSignupPatch).toHaveBeenCalledTimes(2);
  });

  it("does not auto-assign if all preferred roles are at capacity", async () => {
    // Both roles at max capacity
    const fullSignups = [
      makeSignup({
        id: "ff111111-1111-4111-8111-111111111111",
        status: "confirmed",
        assignedRoleId: roleId1,
        email: "full-a@example.com",
      }),
      makeSignup({
        id: "ff222222-2222-4222-8222-222222222222",
        status: "confirmed",
        assignedRoleId: roleId1,
        email: "full-b@example.com",
      }),
      makeSignup({
        id: "ff333333-3333-4333-8333-333333333333",
        status: "confirmed",
        assignedRoleId: roleId1,
        email: "full-c@example.com",
      }),
      makeSignup({
        id: "ff444444-4444-4444-8444-444444444444",
        status: "confirmed",
        assignedRoleId: roleId2,
        email: "full-d@example.com",
      }),
      makeSignup({
        id: "ff555555-5555-4555-8555-555555555555",
        status: "confirmed",
        assignedRoleId: roleId2,
        email: "full-e@example.com",
      }),
    ];
    mockSignupQuery.mockResolvedValue([makeSignup(), ...fullSignups]);

    const result = await verifyVolunteerToken({ tokenId });

    expect(result.success).toBe(true);
    // Only the confirmation patch should run when no role has capacity.
    expect(mockSignupPatch).toHaveBeenCalledTimes(1);
    const organizerNotifyCall = vi.mocked(
      sendVolunteerOrganizerNotificationEmail,
    ).mock.calls[0]?.[0];
    expect(organizerNotifyCall).toMatchObject({
      event: mockEvent,
      signup: {
        email: signupData.email,
      },
    });
    expect(organizerNotifyCall?.signup.assignedRoleId).toBeUndefined();
  });

  it("does not fail confirmation when organizer notification send fails", async () => {
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const testError = new Error("SES organizer notify failed");
    vi.mocked(sendVolunteerOrganizerNotificationEmail).mockRejectedValueOnce(
      testError,
    );

    const result = await verifyVolunteerToken({ tokenId });

    expect(result.success).toBe(true);
    expect(mockTokenDelete).toHaveBeenCalledTimes(1);
    expect(vi.mocked(sendVolunteerReceiptEmail)).toHaveBeenCalledTimes(1);
    expect(consoleSpy).toHaveBeenCalledWith(
      "[verifyVolunteerToken] Failed to send organizer notification",
      expect.objectContaining({
        tokenId,
        eventId,
        volunteerEmail: signupData.email,
      }),
    );
    expect(vi.mocked(Sentry.captureException)).toHaveBeenCalledWith(
      testError,
      expect.objectContaining({
        contexts: expect.objectContaining({
          organizer_notification: expect.objectContaining({
            tokenId,
            eventId,
            signupId: expect.any(String),
            volunteerEmail: signupData.email,
          }),
        }),
      }),
    );

    consoleSpy.mockRestore();
  });

  it("does not auto-assign when shift has no roles", async () => {
    const rolelessEvent = {
      ...mockEvent,
      shifts: [{ ...mockEvent.shifts[0], roles: [] }],
    };
    mockEventGet.mockResolvedValue(rolelessEvent);
    mockTokenGet.mockResolvedValue({
      ...mockToken,
      signupData: { ...signupData, preferredRoleIds: [] },
    });
    mockSignupQuery.mockResolvedValue([makeSignup({ preferredRoleIds: [] })]);

    const result = await verifyVolunteerToken({ tokenId });

    expect(result.success).toBe(true);
    // Only the confirmation patch should run when shift has no roles.
    expect(mockSignupPatch).toHaveBeenCalledTimes(1);
  });

  it("treats a second valid link as idempotent success when signup is already confirmed", async () => {
    // Existing confirmed signup for same email+shift
    mockSignupQuery.mockResolvedValue([makeSignup({ status: "confirmed" })]);

    const result = await verifyVolunteerToken({ tokenId });

    expect(result).toEqual({ success: true, shiftId });
    expect(mockTokenDelete).toHaveBeenCalledTimes(1);
    expect(vi.mocked(sendVolunteerReceiptEmail)).not.toHaveBeenCalled();
    expect(
      vi.mocked(sendVolunteerOrganizerNotificationEmail),
    ).not.toHaveBeenCalled();
  });

  it("does not revive canceled signups when an old token is clicked", async () => {
    mockSignupQuery.mockResolvedValue([makeSignup({ status: "canceled" })]);

    const result = await verifyVolunteerToken({ tokenId });

    expect(result).toEqual({ success: false, shiftId: null });
    expect(mockTokenDelete).toHaveBeenCalledTimes(1);
    expect(mockSignupCreate).not.toHaveBeenCalled();
    expect(mockSignupPatch).not.toHaveBeenCalled();
  });

  it("returns success:false for an expired token without throwing", async () => {
    mockTokenGet.mockResolvedValue({ ...mockToken, ttl: expiredTtl });

    const result = await verifyVolunteerToken({ tokenId });
    expect(result.success).toBe(false);
    expect(mockSignupCreate).not.toHaveBeenCalled();
    expect(vi.mocked(sendVolunteerReceiptEmail)).not.toHaveBeenCalled();
  });

  it("returns success:false for a missing token without throwing", async () => {
    mockTokenGet.mockResolvedValue(null);

    const result = await verifyVolunteerToken({ tokenId });
    expect(result.success).toBe(false);
    expect(mockSignupCreate).not.toHaveBeenCalled();
    expect(vi.mocked(sendVolunteerReceiptEmail)).not.toHaveBeenCalled();
  });

  it("returns success:false when no pending signup exists for the token data", async () => {
    mockSignupQuery.mockResolvedValue([]);

    const result = await verifyVolunteerToken({ tokenId });

    expect(result).toEqual({ success: false, shiftId: null });
    expect(mockTokenDelete).toHaveBeenCalledTimes(1);
    expect(mockSignupPatch).not.toHaveBeenCalled();
    expect(mockSignupCreate).not.toHaveBeenCalled();
    expect(vi.mocked(sendVolunteerReceiptEmail)).not.toHaveBeenCalled();
  });
});

describe("getPublicVolunteerEvent", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockEventGet.mockResolvedValue(mockEvent);
  });

  it("returns signupCounts with confirmed signups counted by role", async () => {
    const confirmedSignup = makeSignup({
      status: "confirmed",
      assignedRoleId: roleId1,
    });
    mockSignupQuery.mockResolvedValue([confirmedSignup]);

    const result = await getPublicVolunteerEvent({ id: eventId });

    expect(result.signupCounts[shiftId]?.[roleId1]).toBe(1);
  });

  it("does not count pending signups in signupCounts", async () => {
    const pendingSignup = makeSignup({ status: "pending" });
    mockSignupQuery.mockResolvedValue([pendingSignup]);

    const result = await getPublicVolunteerEvent({ id: eventId });

    expect(result.signupCounts).toEqual({});
  });

  it("returns confirmed helpers with displayName in FirstName L. format", async () => {
    const confirmedSignup = makeSignup({
      status: "confirmed",
      assignedRoleId: roleId1,
    });
    mockSignupQuery.mockResolvedValue([confirmedSignup]);

    const result = await getPublicVolunteerEvent({ id: eventId });

    expect(result.confirmedHelpers).toHaveLength(1);
    expect(result.confirmedHelpers[0]?.displayName).toBe("Erika M.");
  });

  it("bench: confirmed signup without assignedRoleId is not counted in signupCounts", async () => {
    const benchedSignup = makeSignup({ status: "confirmed" }); // no assignedRoleId
    mockSignupQuery.mockResolvedValue([benchedSignup]);

    const result = await getPublicVolunteerEvent({ id: eventId });

    expect(result.signupCounts).toEqual({});
  });

  it("bench: confirmed signup without assignedRoleId appears in confirmedHelpers with roleId null", async () => {
    const benchedSignup = makeSignup({ status: "confirmed" }); // no assignedRoleId
    mockSignupQuery.mockResolvedValue([benchedSignup]);

    const result = await getPublicVolunteerEvent({ id: eventId });

    expect(result.confirmedHelpers).toHaveLength(1);
    expect(result.confirmedHelpers[0]?.roleId).toBeNull();
  });
});

describe("confirmVolunteerSignup (admin force-confirm)", () => {
  const signupId = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";

  beforeEach(() => {
    vi.clearAllMocks();
    mockSignupGet
      .mockResolvedValueOnce(makeSignup({ id: signupId }))
      .mockResolvedValue(makeSignup({ id: signupId, status: "confirmed" }));
    mockSignupPatch.mockImplementation((_, updates) =>
      makeSignup(updates as never),
    );
  });

  it("sets status to confirmed", async () => {
    const result = await confirmVolunteerSignup({ id: signupId });
    expect(result.status).toBe("confirmed");
    expect(mockSignupPatch).toHaveBeenCalledTimes(1);
  });

  it("throws when signup not found", async () => {
    mockSignupGet.mockResolvedValue(null);
    await expect(confirmVolunteerSignup({ id: signupId })).rejects.toThrow(
      "not found",
    );
  });
});

describe("signup cancellation", () => {
  const signupId = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";

  beforeEach(() => {
    vi.clearAllMocks();
    mockEventGet.mockResolvedValue(mockEvent);
  });

  it("allows volunteer cancellation for confirmed signup before shift start", async () => {
    mockSignupGet
      .mockResolvedValueOnce(makeSignup({ id: signupId, status: "confirmed" }))
      .mockResolvedValue(makeSignup({ id: signupId, status: "canceled" }));
    mockSignupPatch.mockImplementation((_, updates) =>
      makeSignup(updates as never),
    );

    const result = await cancelVolunteerSignupByVolunteer({
      id: signupId,
      email: signupData.email,
    });

    expect(result).toEqual({ success: true, code: "ok" });
    expect(mockSignupPatch).toHaveBeenCalledTimes(1);
    expect(vi.mocked(sendVolunteerCancellationEmail)).toHaveBeenCalledTimes(1);
    expect(
      vi.mocked(sendVolunteerOrganizerCancellationNotificationEmail),
    ).toHaveBeenCalledWith(
      expect.objectContaining({
        canceledBy: "volunteer",
      }),
    );
  });

  it("preserves the assigned role for organizer cancellation emails", async () => {
    const signupWithAssignedRole = makeSignup({
      id: signupId,
      status: "confirmed",
      assignedRoleId: roleId1,
    });
    mockSignupGet
      .mockResolvedValueOnce(signupWithAssignedRole)
      .mockResolvedValue({
        data: {
          ...signupWithAssignedRole,
          status: "canceled",
          assignedRoleId: undefined,
        },
      });
    mockSignupPatch.mockImplementation((_, updates) =>
      makeSignup(updates as never),
    );

    await cancelVolunteerSignupByVolunteer({
      id: signupId,
      email: signupData.email,
    });

    expect(
      vi.mocked(sendVolunteerOrganizerCancellationNotificationEmail),
    ).toHaveBeenCalledWith(
      expect.objectContaining({
        canceledBy: "volunteer",
        signup: expect.objectContaining({ assignedRoleId: roleId1 }),
      }),
    );
  });

  it("returns generic invalid result for email mismatch", async () => {
    mockSignupGet.mockResolvedValue(
      makeSignup({ id: signupId, status: "confirmed" }),
    );

    const result = await cancelVolunteerSignupByVolunteer({
      id: signupId,
      email: "wrong@example.com",
    });

    expect(result).toEqual({ success: false, code: "invalid" });
    expect(mockSignupPatch).not.toHaveBeenCalled();
  });

  it("returns already_canceled for repeated cancellation", async () => {
    mockSignupGet.mockResolvedValue(
      makeSignup({ id: signupId, status: "canceled" }),
    );

    const result = await cancelVolunteerSignupByVolunteer({
      id: signupId,
      email: signupData.email,
    });

    expect(result).toEqual({ success: false, code: "already_canceled" });
    expect(mockSignupPatch).not.toHaveBeenCalled();
  });

  it("rejects volunteer cancellation after shift start", async () => {
    const startedEvent = {
      ...mockEvent,
      shifts: [{ ...mockEvent.shifts[0], startDate: pastDate }],
    };
    mockEventGet.mockResolvedValue(startedEvent);
    mockSignupGet.mockResolvedValue(
      makeSignup({ id: signupId, status: "confirmed" }),
    );

    const result = await cancelVolunteerSignupByVolunteer({
      id: signupId,
      email: signupData.email,
    });

    expect(result).toEqual({ success: false, code: "shift_started" });
    expect(mockSignupPatch).not.toHaveBeenCalled();
  });

  it("allows admin cancellation for pending signups", async () => {
    mockSignupGet
      .mockResolvedValueOnce(makeSignup({ id: signupId, status: "pending" }))
      .mockResolvedValue(makeSignup({ id: signupId, status: "canceled" }));
    mockSignupPatch.mockImplementation((_, updates) =>
      makeSignup(updates as never),
    );

    const result = await cancelVolunteerSignupByAdmin({ id: signupId });

    expect(result.status).toBe("canceled");
    expect(mockSignupPatch).toHaveBeenCalledTimes(1);
    expect(
      vi.mocked(sendVolunteerOrganizerCancellationNotificationEmail),
    ).toHaveBeenCalledWith(
      expect.objectContaining({
        canceledBy: "admin",
      }),
    );
  });
});

// ── Bulk email tests ────────────────────────────────────────────────────────

describe("sendBulkVolunteerEventEmail", () => {
  const shift2Id = "aaaaaaaa-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
  const roleId3 = "33333333-3333-4333-8333-333333333333";

  const mockEventWithTwoShifts = {
    ...mockEvent,
    shifts: [
      ...mockEvent.shifts,
      {
        id: shift2Id,
        label: "Abbau",
        startDate: futureDate,
        roles: [
          { id: roleId3, label: "Aufräumen", minCapacity: 1, maxCapacity: 5 },
        ],
      },
    ],
  };

  function makeConfirmedSignup(
    overrides: Partial<ReturnType<typeof makeSignup>> = {},
  ) {
    return makeSignup({
      status: "confirmed",
      assignedRoleId: roleId1,
      ...overrides,
    });
  }

  beforeEach(() => {
    vi.clearAllMocks();
    mockEventGet.mockResolvedValue(mockEvent);
  });

  it("sends one email per unique confirmed signup email address", async () => {
    const confirmed1 = makeConfirmedSignup({
      id: "cc111111-1111-4111-8111-111111111111",
      email: "a@example.com",
    });
    const confirmed2 = makeConfirmedSignup({
      id: "cc222222-2222-4222-8222-222222222222",
      email: "b@example.com",
    });
    mockSignupQuery.mockResolvedValue([confirmed1, confirmed2]);

    const result = await sendBulkVolunteerEventEmail({
      eventId,
      subject: "Test",
      htmlBody: "<p>Hallo</p>",
    });

    expect(vi.mocked(sendBulkVolunteerEmail)).toHaveBeenCalledTimes(3);
    expect(result.sent).toBe(3);
    expect(result.failed).toHaveLength(0);
  });

  it("sends the organizer a copy even without confirmed signups", async () => {
    mockSignupQuery.mockResolvedValue([]);

    const result = await sendBulkVolunteerEventEmail({
      eventId,
      subject: "Test",
      htmlBody: "<p>Hallo</p>",
    });

    expect(vi.mocked(sendBulkVolunteerEmail)).toHaveBeenCalledTimes(1);
    expect(vi.mocked(sendBulkVolunteerEmail)).toHaveBeenCalledWith(
      expect.objectContaining({
        toEmail: organizerEmail,
        organizerEmail,
      }),
    );
    expect(result.sent).toBe(1);
    expect(result.failed).toHaveLength(0);
  });

  it("excludes pending signups", async () => {
    const confirmed = makeConfirmedSignup({
      id: "cc111111-1111-4111-8111-111111111111",
      email: "a@example.com",
    });
    const pending = makeSignup({
      id: "cc222222-2222-4222-8222-222222222222",
      email: "b@example.com",
      status: "pending",
    });
    mockSignupQuery.mockResolvedValue([confirmed, pending]);

    const result = await sendBulkVolunteerEventEmail({
      eventId,
      subject: "Test",
      htmlBody: "<p>Hallo</p>",
    });

    expect(vi.mocked(sendBulkVolunteerEmail)).toHaveBeenCalledTimes(2);
    expect(result.sent).toBe(2);
  });

  it("deduplicates recipients by email case-insensitively", async () => {
    const s1 = makeConfirmedSignup({
      id: "cc111111-1111-4111-8111-111111111111",
      email: "Erika@example.com",
    });
    const s2 = makeConfirmedSignup({
      id: "cc222222-2222-4222-8222-222222222222",
      email: "erika@example.com",
    });
    mockSignupQuery.mockResolvedValue([s1, s2]);

    const result = await sendBulkVolunteerEventEmail({
      eventId,
      subject: "Test",
      htmlBody: "<p>Hallo</p>",
    });

    expect(vi.mocked(sendBulkVolunteerEmail)).toHaveBeenCalledTimes(2);
    expect(result.sent).toBe(2);
  });

  it("deduplicates the organizer when they signed up themself", async () => {
    const organizerSignup = makeConfirmedSignup({
      id: "cc111111-1111-4111-8111-111111111111",
      email: "Veranstalter@example.com",
      firstName: "Max",
      lastName: "Muster",
    });
    mockSignupQuery.mockResolvedValue([organizerSignup]);

    const result = await sendBulkVolunteerEventEmail({
      eventId,
      subject: "Test",
      htmlBody: "<p>Hallo</p>",
    });

    expect(vi.mocked(sendBulkVolunteerEmail)).toHaveBeenCalledTimes(1);
    expect(vi.mocked(sendBulkVolunteerEmail)).toHaveBeenCalledWith(
      expect.objectContaining({
        toEmail: organizerEmail,
      }),
    );
    expect(result.sent).toBe(1);
  });

  it("filters by shiftIds", async () => {
    mockEventGet.mockResolvedValue(mockEventWithTwoShifts);
    const inShift1 = makeConfirmedSignup({
      id: "cc111111-1111-4111-8111-111111111111",
      email: "a@example.com",
      shiftId,
    });
    const inShift2 = makeConfirmedSignup({
      id: "cc222222-2222-4222-8222-222222222222",
      email: "b@example.com",
      shiftId: shift2Id,
      assignedRoleId: roleId3,
    });
    mockSignupQuery.mockResolvedValue([inShift1, inShift2]);

    const result = await sendBulkVolunteerEventEmail({
      eventId,
      subject: "Test",
      htmlBody: "<p>Hallo</p>",
      filters: { shiftIds: [shiftId] },
    });

    expect(vi.mocked(sendBulkVolunteerEmail)).toHaveBeenCalledTimes(2);
    expect(result.sent).toBe(2);
  });

  it("filters by roleIds (assigned role)", async () => {
    const withRole1 = makeConfirmedSignup({
      id: "cc111111-1111-4111-8111-111111111111",
      email: "a@example.com",
      assignedRoleId: roleId1,
    });
    const withRole2 = makeConfirmedSignup({
      id: "cc222222-2222-4222-8222-222222222222",
      email: "b@example.com",
      assignedRoleId: roleId2,
    });
    mockSignupQuery.mockResolvedValue([withRole1, withRole2]);

    const result = await sendBulkVolunteerEventEmail({
      eventId,
      subject: "Test",
      htmlBody: "<p>Hallo</p>",
      filters: { roleIds: [roleId1] },
    });

    expect(vi.mocked(sendBulkVolunteerEmail)).toHaveBeenCalledTimes(2);
    expect(result.sent).toBe(2);
  });

  it("filters by date of birth range", async () => {
    // signupData uses dateOfBirth "1990-01-15"
    const inRange = makeConfirmedSignup({
      id: "cc111111-1111-4111-8111-111111111111",
      email: "a@example.com",
      dateOfBirth: "1995-06-01",
    });
    const outOfRange = makeConfirmedSignup({
      id: "cc222222-2222-4222-8222-222222222222",
      email: "b@example.com",
      dateOfBirth: "1980-01-01",
    });
    mockSignupQuery.mockResolvedValue([inRange, outOfRange]);

    const result = await sendBulkVolunteerEventEmail({
      eventId,
      subject: "Test",
      htmlBody: "<p>Hallo</p>",
      filters: { minDateOfBirth: "1990-01-01", maxDateOfBirth: "2000-12-31" },
    });

    expect(vi.mocked(sendBulkVolunteerEmail)).toHaveBeenCalledTimes(2);
    expect(result.sent).toBe(2);
  });

  it("passes organizer email as Reply-To to sendBulkVolunteerEmail", async () => {
    const confirmed = makeConfirmedSignup({
      id: "cc111111-1111-4111-8111-111111111111",
      email: "a@example.com",
    });
    mockSignupQuery.mockResolvedValue([confirmed]);

    await sendBulkVolunteerEventEmail({
      eventId,
      subject: "Test Betreff",
      htmlBody: "<p>Hallo</p>",
    });

    expect(vi.mocked(sendBulkVolunteerEmail)).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        toEmail: organizerEmail,
        subject: "Test Betreff",
        organizerEmail,
      }),
    );
  });

  it("reports partial failures without throwing", async () => {
    const s1 = makeConfirmedSignup({
      id: "cc111111-1111-4111-8111-111111111111",
      email: "a@example.com",
    });
    const s2 = makeConfirmedSignup({
      id: "cc222222-2222-4222-8222-222222222222",
      email: "b@example.com",
    });
    mockSignupQuery.mockResolvedValue([s1, s2]);

    vi.mocked(sendBulkVolunteerEmail)
      .mockResolvedValueOnce(undefined) // first succeeds
      .mockRejectedValueOnce(new Error("SES throttle")); // second fails

    const result = await sendBulkVolunteerEventEmail({
      eventId,
      subject: "Test",
      htmlBody: "<p>Hallo</p>",
    });

    expect(result.sent).toBe(2);
    expect(result.failed).toHaveLength(1);
    expect(result.failed[0]?.error).toBe("SES throttle");
  });
});

describe("handleUpdateVolunteerEvent", () => {
  const rejectPolicy = { registrationPolicy: "reject" as const };
  const clearPolicy = { registrationPolicy: "clearAssignedRole" as const };

  const shiftsWithoutRole1 = [
    {
      ...mockEvent.shifts[0],
      roles: mockEvent.shifts[0].roles.filter((r) => r.id !== roleId1),
    },
  ];

  it("clears assignedRoleId when a deleted role still has an active signup (admin UI path)", async () => {
    mockEventGet.mockResolvedValue(mockEvent);
    const signup = makeSignup({
      shiftId,
      status: "confirmed",
      assignedRoleId: roleId1,
    });
    mockSignupQuery.mockResolvedValue([signup]);
    mockSignupPatch.mockResolvedValue({ ...signup, assignedRoleId: undefined });
    mockEventPatch.mockResolvedValue({
      ...mockEvent,
      shifts: shiftsWithoutRole1,
    });

    await handleUpdateVolunteerEvent(
      eventId,
      { shifts: shiftsWithoutRole1 },
      clearPolicy,
    );

    expect(mockSignupPatch).toHaveBeenCalledWith(
      signup.id,
      { updatedAt: expect.any(String) },
      ["assignedRoleId"],
    );
    expect(mockEventPatch).toHaveBeenCalled();
  });

  it("rejects removing a role with an assigned signup (reject policy)", async () => {
    mockEventGet.mockResolvedValue(mockEvent);
    mockSignupQuery.mockResolvedValue([
      makeSignup({ shiftId, status: "confirmed", assignedRoleId: roleId1 }),
    ]);

    await expect(
      handleUpdateVolunteerEvent(
        eventId,
        { shifts: shiftsWithoutRole1 },
        rejectPolicy,
      ),
    ).rejects.toBeInstanceOf(VolunteerEventUpdateConflictError);

    expect(mockEventPatch).not.toHaveBeenCalled();
  });

  it("rejects removing a whole shift with active signups (reject policy)", async () => {
    mockEventGet.mockResolvedValue(mockEvent);
    mockSignupQuery.mockResolvedValue([
      makeSignup({ shiftId, status: "confirmed" }),
    ]);

    await expect(
      handleUpdateVolunteerEvent(eventId, { shifts: [] }, rejectPolicy),
    ).rejects.toBeInstanceOf(VolunteerEventUpdateConflictError);

    expect(mockEventPatch).not.toHaveBeenCalled();
  });

  it("rejects removing a role listed only in preferredRoleIds (reject policy)", async () => {
    mockEventGet.mockResolvedValue(mockEvent);
    mockSignupQuery.mockResolvedValue([
      makeSignup({
        shiftId,
        status: "confirmed",
        assignedRoleId: undefined,
        preferredRoleIds: [roleId1],
      }),
    ]);

    await expect(
      handleUpdateVolunteerEvent(
        eventId,
        { shifts: shiftsWithoutRole1 },
        rejectPolicy,
      ),
    ).rejects.toBeInstanceOf(VolunteerEventUpdateConflictError);
  });

  it("blocks pending signups from shift removal (reject policy)", async () => {
    mockEventGet.mockResolvedValue(mockEvent);
    mockSignupQuery.mockResolvedValue([
      makeSignup({ shiftId, status: "pending" }),
    ]);

    await expect(
      handleUpdateVolunteerEvent(eventId, { shifts: [] }, rejectPolicy),
    ).rejects.toBeInstanceOf(VolunteerEventUpdateConflictError);
  });

  it("allows removing shifts when only canceled signups reference them (reject policy)", async () => {
    mockEventGet.mockResolvedValue(mockEvent);
    mockSignupQuery.mockResolvedValue([
      makeSignup({ shiftId, status: "canceled" }),
    ]);
    mockEventPatch.mockResolvedValue({ ...mockEvent, shifts: [] });

    await handleUpdateVolunteerEvent(eventId, { shifts: [] }, rejectPolicy);

    expect(mockEventPatch).toHaveBeenCalled();
  });

  it("rejects role removal for benched signups with preferredRoleIds only (reject policy)", async () => {
    mockEventGet.mockResolvedValue(mockEvent);
    mockSignupQuery.mockResolvedValue([
      makeSignup({
        shiftId,
        status: "confirmed",
        assignedRoleId: undefined,
        preferredRoleIds: [roleId2],
      }),
    ]);

    await expect(
      handleUpdateVolunteerEvent(
        eventId,
        {
          shifts: [
            {
              ...mockEvent.shifts[0],
              roles: mockEvent.shifts[0].roles.filter((r) => r.id !== roleId2),
            },
          ],
        },
        rejectPolicy,
      ),
    ).rejects.toBeInstanceOf(VolunteerEventUpdateConflictError);
  });
});
