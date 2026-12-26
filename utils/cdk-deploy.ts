/**
 * Whether account-baseline stacks (Budget, Monitoring) should be deployed.
 *
 * These stacks are not branch-scoped: prod always gets them; dev only on shared-dev
 * (sanitized branch empty / main). Feature branches skip them.
 */
export function shouldDeployAccountOpsStacks(args: {
  isProd: boolean;
  branch: string;
}): boolean {
  return args.isProd || !args.branch;
}

/**
 * Whether the account-scoped CloudFront ACM certificate stack should be in the app.
 *
 * Included on every deploy (`cdk deploy --all`) so the first prod/feature deploy
 * can create it. Omitted when `CDK_DESTROY=true` so branch cleanup never tears
 * down the shared us-east-1 certificate.
 */
export function shouldDeployCloudFrontCertificateStack(args: {
  isDestroy: boolean;
}): boolean {
  return !args.isDestroy;
}
