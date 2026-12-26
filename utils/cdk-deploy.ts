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
 * Always deploy it with `cdk deploy --all` (idempotent shared stack). Never include
 * it when `CDK_DESTROY=true` so branch cleanup cannot tear down the shared cert.
 */
export function shouldDeployCloudFrontCertificateStack(args: {
  isDestroy: boolean;
}): boolean {
  return !args.isDestroy;
}
