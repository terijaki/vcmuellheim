import {
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
} from "@aws-sdk/lib-dynamodb";
import { mockClient } from "aws-sdk-client-mock";
import { beforeEach, describe, expect, it } from "bun:test";
import { EventRepository } from "./content-entities-repository";

const ddbMock = mockClient(DynamoDBDocumentClient);

const eventId = "22222222-2222-4222-8222-222222222222";

const storedEvent = {
  pk: `event#${eventId}`,
  sk: "event",
  gsi1pk: "event",
  gsi1sk: "2026-06-01T10:00:00.000Z",
  id: eventId,
  type: "event" as const,
  title: "Training",
  description: "Bring shoes",
  startDate: "2026-06-01T10:00:00.000Z",
  location: "Halle",
  ttl: 1_700_000_000,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

describe("EventRepository.update", () => {
  beforeEach(() => {
    ddbMock.reset();
    process.env.CONTENT_TABLE_NAME = "content-test";
    ddbMock.on(GetCommand).resolves({ Item: storedEvent });
    ddbMock.on(PutCommand).resolves({});
  });

  it("removes optional fields when the patch sets them to undefined", async () => {
    const repo = new EventRepository(ddbMock as never, "content-test");
    const updated = await repo.update(eventId, {
      description: undefined,
      location: undefined,
      variant: undefined,
      updatedAt: "2026-02-01T00:00:00.000Z",
    });

    expect(updated?.description).toBeUndefined();
    expect(updated).not.toHaveProperty("description");
    expect(updated).not.toHaveProperty("location");
    expect(updated?.title).toBe("Training");

    const put = ddbMock.commandCalls(PutCommand)[0]?.args[0].input
      .Item as Record<string, unknown>;
    expect(put).toBeDefined();
    expect(put).not.toHaveProperty("description");
    expect(put).not.toHaveProperty("location");
  });
});
