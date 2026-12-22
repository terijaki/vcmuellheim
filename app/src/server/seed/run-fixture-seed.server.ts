/**
 * Reset and seed the content table, then rewrite homepage snapshots.
 * Invoked only from the feature-branch seed route.
 */

import { docClient } from "@/lib/db/client";
import { getContentTableName, getSocialTableName } from "@/lib/db/env";
import { seedEntityWriters } from "@/lib/fixture-seed/common";
import { rebuildAllPublicSnapshots } from "@/lib/read-models/public-snapshots";
import { S3Client } from "@aws-sdk/client-s3";
import { grantCmsAdmin } from "@/lib/fixture-seed/cms-admin";
import { cleanupDatabase, type SeedContext } from "@/lib/fixture-seed/common";
import { seedBusData } from "@/lib/fixture-seed/bus";
import { seedEventsData } from "@/lib/fixture-seed/events";
import { seedInstagramData } from "@/lib/fixture-seed/instagram";
import { seedLocationsData } from "@/lib/fixture-seed/locations";
import { seedMembersData } from "@/lib/fixture-seed/members";
import { seedNewsData } from "@/lib/fixture-seed/news";
import { seedSponsorsData } from "@/lib/fixture-seed/sponsors";
import { seedTeamsData } from "@/lib/fixture-seed/teams";
import { seedVolunteerEventsData } from "@/lib/fixture-seed/volunteer-events";

function createDeployedSeedContext(): SeedContext {
  const cdkEnvironment = process.env.CDK_ENVIRONMENT || "dev";
  if (cdkEnvironment === "prod") {
    throw new Error("Cannot seed production environment");
  }
  const s3Bucket = process.env.MEDIA_BUCKET_NAME;
  if (!s3Bucket) {
    throw new Error("MEDIA_BUCKET_NAME is not set");
  }

  return {
    cdkEnvironment,
    s3Bucket,
    contentTableName: getContentTableName(),
    socialTableName: getSocialTableName(),
    entities: seedEntityWriters,
    docClient,
    s3Client: new S3Client({
      region: process.env.AWS_REGION || "eu-central-1",
    }),
    locationCache: [],
    membersCache: [],
    teamCache: [],
  };
}

export async function runFixtureSeed(options?: {
  adminEmail?: string;
}): Promise<void> {
  const ctx = createDeployedSeedContext();
  await cleanupDatabase(ctx);
  await seedLocationsData(ctx);
  await seedMembersData(ctx);
  if (options?.adminEmail) {
    const result = await grantCmsAdmin(null, options.adminEmail);
    console.log(
      `CMS admin seed (${result.status}): ${result.status === "unchanged" ? `${result.email} (${result.authRole})` : result.email}`,
    );
  }
  await seedTeamsData(ctx);
  await seedNewsData(ctx);
  await seedInstagramData(ctx);
  await seedSponsorsData(ctx);
  await seedEventsData(ctx);
  await seedVolunteerEventsData(ctx);
  await seedBusData(ctx);
  await rebuildAllPublicSnapshots();
}
