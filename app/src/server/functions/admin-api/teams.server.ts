/**
 * HTTP adapter for programmatic teams access.
 */

import { teamSchema, trainingScheduleSchema } from "@/lib/db/schemas";
import { z } from "zod";
import { validateTeamPictureS3Keys } from "../../admin-cms-media";
import { toAdminTeamResponse } from "../../admin-team-images";
import {
  handleCreateTeam,
  handleDeleteTeam,
  handleGetTeamById,
  handleListTeams,
  handleUpdateTeam,
} from "../teams.server";
import {
  errorResponse,
  invalidBodyResponse,
  json,
  readJsonBody,
  requireApiKeyScope,
  resourceId,
} from "./http.server";

const teamBodySchema = teamSchema.omit({
  id: true,
  type: true,
  createdAt: true,
  updatedAt: true,
  slug: true,
});

const createTeamBodySchema = teamBodySchema;

const updateTeamBodySchema = teamBodySchema
  .partial()
  .extend({
    description: z.string().nullable().optional(),
    sbvvTeamId: z.string().nullable().optional(),
    ageGroup: z.string().nullable().optional(),
    league: z.string().nullable().optional(),
    experienceLevels: teamSchema.shape.experienceLevels.nullable().optional(),
    trainingSchedules: z.array(trainingScheduleSchema).optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: "At least one field is required",
  });

function validatePictureKeysField(keys: string[] | undefined): Response | null {
  if (!keys || keys.length === 0) return null;
  const message = validateTeamPictureS3Keys(keys);
  if (message) {
    return errorResponse(400, "invalid", message, {
      details: [{ path: "pictureS3Keys", message }],
    });
  }
  return null;
}

async function jsonTeam(
  team: Parameters<typeof toAdminTeamResponse>[0],
  status = 200,
): Promise<Response> {
  const body = await toAdminTeamResponse(team);
  return json(body, status);
}

async function jsonTeamList(result: {
  items: Parameters<typeof toAdminTeamResponse>[0][];
}) {
  const items = await Promise.all(
    result.items.map((team) => toAdminTeamResponse(team)),
  );
  return json({ items });
}

export async function listTeamsApi(request: Request): Promise<Response> {
  const denied = await requireApiKeyScope(request, "teams");
  if (denied) return denied;

  try {
    const result = await handleListTeams();
    return jsonTeamList(result);
  } catch (error) {
    console.error(error);
    return errorResponse(500, "internal", "Failed to list teams");
  }
}

export async function getTeamApi(
  request: Request,
  idParam: string,
): Promise<Response> {
  const id = resourceId(idParam);
  if (!id) return errorResponse(404, "not_found", "Team not found");

  const denied = await requireApiKeyScope(request, "teams");
  if (denied) return denied;

  try {
    const team = await handleGetTeamById(id);
    if (!team) return errorResponse(404, "not_found", "Team not found");
    return jsonTeam(team);
  } catch (error) {
    console.error(error);
    return errorResponse(500, "internal", "Failed to read team");
  }
}

export async function createTeamApi(request: Request): Promise<Response> {
  const denied = await requireApiKeyScope(request, "teams");
  if (denied) return denied;

  const body = await readJsonBody(request);
  if (!body.ok) return errorResponse(400, "invalid", "Invalid JSON body");

  const parsed = createTeamBodySchema.safeParse(body.raw);
  if (!parsed.success) return invalidBodyResponse(parsed.error);

  const keyError = validatePictureKeysField(parsed.data.pictureS3Keys);
  if (keyError) return keyError;

  try {
    const team = await handleCreateTeam({ ...parsed.data, type: "team" });
    return jsonTeam(team, 201);
  } catch (error) {
    console.error(error);
    return errorResponse(500, "internal", "Failed to create team");
  }
}

export async function updateTeamApi(
  request: Request,
  idParam: string,
): Promise<Response> {
  const id = resourceId(idParam);
  if (!id) return errorResponse(404, "not_found", "Team not found");

  const denied = await requireApiKeyScope(request, "teams");
  if (denied) return denied;

  const body = await readJsonBody(request);
  if (!body.ok) return errorResponse(400, "invalid", "Invalid JSON body");

  const parsed = updateTeamBodySchema.safeParse(body.raw);
  if (!parsed.success) return invalidBodyResponse(parsed.error);

  const keyError = validatePictureKeysField(parsed.data.pictureS3Keys);
  if (keyError) return keyError;

  try {
    const existing = await handleGetTeamById(id);
    if (!existing) return errorResponse(404, "not_found", "Team not found");
    const team = await handleUpdateTeam(id, parsed.data);
    return jsonTeam(team);
  } catch (error) {
    if (error instanceof Error && error.message.includes("not found")) {
      return errorResponse(404, "not_found", "Team not found");
    }
    console.error(error);
    return errorResponse(500, "internal", "Failed to update team");
  }
}

export async function deleteTeamApi(
  request: Request,
  idParam: string,
): Promise<Response> {
  const id = resourceId(idParam);
  if (!id) return errorResponse(404, "not_found", "Team not found");

  const denied = await requireApiKeyScope(request, "teams");
  if (denied) return denied;

  try {
    const existing = await handleGetTeamById(id);
    if (!existing) return errorResponse(404, "not_found", "Team not found");
    await handleDeleteTeam(id);
    return json({ success: true as const });
  } catch (error) {
    console.error(error);
    return errorResponse(500, "internal", "Failed to delete team");
  }
}
