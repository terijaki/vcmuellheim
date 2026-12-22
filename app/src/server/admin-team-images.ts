import type { Team } from "@/lib/db/types";
import { handleGetFileUrls } from "./functions/upload.server";

export type AdminTeamResponse = Team & {
  pictureUrls: string[];
};

export async function toAdminTeamResponse(
  team: Team,
): Promise<AdminTeamResponse> {
  const keys = team.pictureS3Keys ?? [];
  const pictureUrls = keys.length > 0 ? await handleGetFileUrls(keys) : [];
  return { ...team, pictureUrls };
}
