//
// This file contains variables which are required for several features across the project. They are influenced from external factors and they are put here to easily change these from a central location. They are not sensitive in any way and we are not using environmental variables here for this reason.
//
/** General information about the club. */
export const Club = {
  domain: "vcmuellheim.de" as const,
  url: "https://vcmuellheim.de" as const,
  name: "Volleyballclub Müllheim e.V." as const,
  shortName: "VC Müllheim" as const,
  email: "info@vcmuellheim.de" as const,
  city: "Müllheim" as const,
  postalCode: 79379 as const,
  slug: "vcmuellheim" as const,
};
/** The clubs details on the SAMS platform. */
export const SAMS = {
  name: "VC Müllheim" as const,
  targetClubs: [
    { name: "VC Müllheim" },
    { name: "Markgräfler Volleys" },
    // { name: "TV Staufen" },
  ] as const,
  association: {
    name: "Südbadischer Volleyball-Verband" as const,
    shortName: "SBVV" as const,
  },
};
/** The clubs Instagram settings. */
export const Instagram = {
  mainAccount: "vcmuellheim" as const,
};
/** Shared Sentry configuration for the webapp runtime. */
export const Sentry = {
  dsn: "https://fa39728bab836eac8258598505b891fe@o4509428230979584.ingest.de.sentry.io/4509428234322000" as const,
};
/** AWS DNS resources (environment-specific). Hosted zones and regional ACM stay manual. */
export const DNS = {
  // Production DNS (root domain vcmuellheim.de)
  prod: {
    accountId: "041632640830" as const,
    hostedZoneId: "Z07941341PJZD0BLY5RYX" as const,
    hostedZoneName: "vcmuellheim.de" as const,
    /** Regional (eu-central-1) ACM certificate — still created manually. */
    certificateArn:
      "arn:aws:acm:eu-central-1:041632640830:certificate/049df86f-2947-466c-b967-095e95787365" as const,
  },
  // Development DNS (new.vcmuellheim.de subdomain)
  dev: {
    accountId: "418553863544" as const,
    hostedZoneId: "Z03321631DB0YW48LDV0Z" as const,
    hostedZoneName: "new.vcmuellheim.de" as const,
    /** Regional (eu-central-1) ACM certificate — still created manually. */
    certificateArn:
      "arn:aws:acm:eu-central-1:418553863544:certificate/10ad4348-defc-4490-a8f2-e6a2809536b6" as const,
  },
} as const;

/** AWS SES mail configuration (manually created, environment-specific). */
export const Mail = {
  prod: {
    recipientDomain: "vcmuellheim.de" as const,
    inboundBucketName: "vcm-mail-inbound-041632640830-eu-central-1-an" as const,
    receiptRuleSetName: "vcm-inbound-prod" as const,
    receiptRuleName: "store-inbound-prod" as const,
    systemFromEmail: "postmaster@vcmuellheim.de" as const,
    sesRegion: "eu-central-1" as const,
  },
  dev: {
    recipientDomain: "new.vcmuellheim.de" as const,
    inboundBucketName: "vcm-mail-inbound-418553863544-eu-central-1-an" as const,
    receiptRuleSetName: "vcm-inbound-dev" as const,
    receiptRuleName: "store-inbound-dev" as const,
    systemFromEmail: "postmaster@new.vcmuellheim.de" as const,
    sesRegion: "eu-central-1" as const,
  },
} as const;
