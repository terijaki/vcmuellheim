/**
 * HTTP adapter for programmatic events access.
 */

import { eventSchema } from "@/lib/db/schemas";
import { z } from "zod";
import {
  handleCreateEvent,
  handleDeleteEvent,
  handleGetEventById,
  handleListAllEvents,
  handleUpdateEvent,
} from "../events.server";
import {
  errorResponse,
  invalidBodyResponse,
  json,
  readJsonBody,
  requireApiKeyScope,
  resourceId,
} from "./http.server";

const eventBodySchema = eventSchema.omit({
  id: true,
  type: true,
  createdAt: true,
  updatedAt: true,
  ttl: true,
});

const createEventBodySchema = eventBodySchema;

const updateEventBodySchema = eventBodySchema
  .partial()
  .extend({
    description: z.string().nullable().optional(),
    location: z.string().nullable().optional(),
    variant: z.string().nullable().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: "At least one field is required",
  });

export async function listEventsApi(request: Request): Promise<Response> {
  const denied = await requireApiKeyScope(request, "events");
  if (denied) return denied;

  try {
    const result = await handleListAllEvents();
    return json({ items: result.items });
  } catch (error) {
    console.error(error);
    return errorResponse(500, "internal", "Failed to list events");
  }
}

export async function getEventApi(
  request: Request,
  idParam: string,
): Promise<Response> {
  const id = resourceId(idParam);
  if (!id) return errorResponse(404, "not_found", "Event not found");

  const denied = await requireApiKeyScope(request, "events");
  if (denied) return denied;

  try {
    const event = await handleGetEventById(id);
    if (!event) return errorResponse(404, "not_found", "Event not found");
    return json(event);
  } catch (error) {
    console.error(error);
    return errorResponse(500, "internal", "Failed to read event");
  }
}

export async function createEventApi(request: Request): Promise<Response> {
  const denied = await requireApiKeyScope(request, "events");
  if (denied) return denied;

  const body = await readJsonBody(request);
  if (!body.ok) return errorResponse(400, "invalid", "Invalid JSON body");

  const parsed = createEventBodySchema.safeParse(body.raw);
  if (!parsed.success) return invalidBodyResponse(parsed.error);

  try {
    const event = await handleCreateEvent({ ...parsed.data, type: "event" });
    return json(event, 201);
  } catch (error) {
    console.error(error);
    return errorResponse(500, "internal", "Failed to create event");
  }
}

export async function updateEventApi(
  request: Request,
  idParam: string,
): Promise<Response> {
  const id = resourceId(idParam);
  if (!id) return errorResponse(404, "not_found", "Event not found");

  const denied = await requireApiKeyScope(request, "events");
  if (denied) return denied;

  const body = await readJsonBody(request);
  if (!body.ok) return errorResponse(400, "invalid", "Invalid JSON body");

  const parsed = updateEventBodySchema.safeParse(body.raw);
  if (!parsed.success) return invalidBodyResponse(parsed.error);

  try {
    const existing = await handleGetEventById(id);
    if (!existing) return errorResponse(404, "not_found", "Event not found");
    const event = await handleUpdateEvent(id, parsed.data);
    return json(event);
  } catch (error) {
    if (error instanceof Error && error.message.includes("not found")) {
      return errorResponse(404, "not_found", "Event not found");
    }
    console.error(error);
    return errorResponse(500, "internal", "Failed to update event");
  }
}

export async function deleteEventApi(
  request: Request,
  idParam: string,
): Promise<Response> {
  const id = resourceId(idParam);
  if (!id) return errorResponse(404, "not_found", "Event not found");

  const denied = await requireApiKeyScope(request, "events");
  if (denied) return denied;

  try {
    const existing = await handleGetEventById(id);
    if (!existing) return errorResponse(404, "not_found", "Event not found");
    await handleDeleteEvent(id);
    return json({ success: true as const });
  } catch (error) {
    console.error(error);
    return errorResponse(500, "internal", "Failed to delete event");
  }
}
