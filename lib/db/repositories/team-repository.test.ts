import {
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
} from "@aws-sdk/lib-dynamodb";
import { mockClient } from "aws-sdk-client-mock";
import { beforeEach, describe, expect, it } from "bun:test";
import { TeamRepository } from "./team-repository";

const ddbMock = mockClient(DynamoDBDocumentClient);

const teamId = "11111111-1111-4111-8111-111111111111";

const storedTeam = {
  pk: `team#${teamId}`,
  sk: "team",
  gsi1pk: "team",
  gsi1sk: "damen-1",
  id: teamId,
  type: "team" as const,
  name: "Damen 1",
  slug: "damen-1",
  gender: "female" as const,
  league: "Oberliga",
  isYouth: false,
  experienceLevels: ["league"] as const,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

describe("TeamRepository.update", () => {
  beforeEach(() => {
    ddbMock.reset();
    process.env.CONTENT_TABLE_NAME = "content-test";
    ddbMock.on(GetCommand).resolves({ Item: storedTeam });
    ddbMock.on(PutCommand).resolves({});
  });

  it("removes nullable string fields when the patch sets them to undefined", async () => {
    const repo = new TeamRepository(ddbMock as never, "content-test");
    const updated = await repo.update(teamId, {
      description: undefined,
      league: undefined,
      updatedAt: "2026-02-01T00:00:00.000Z",
    });

    expect(updated).not.toHaveProperty("description");
    expect(updated?.league).toBeUndefined();
    const put = ddbMock.commandCalls(PutCommand)[0]?.args[0].input
      .Item as Record<string, unknown>;
    expect(put).not.toHaveProperty("league");
  });

  it("removes experienceLevels when the patch sets them to undefined", async () => {
    const repo = new TeamRepository(ddbMock as never, "content-test");
    const updated = await repo.update(teamId, {
      experienceLevels: undefined,
      updatedAt: "2026-02-01T00:00:00.000Z",
    });

    expect(updated?.experienceLevels).toBeUndefined();
    expect(updated).not.toHaveProperty("experienceLevels");

    const put = ddbMock.commandCalls(PutCommand)[0]?.args[0].input
      .Item as Record<string, unknown>;
    expect(put).toBeDefined();
    expect(put).not.toHaveProperty("experienceLevels");
    expect(put.league).toBe("Oberliga");
  });
});
