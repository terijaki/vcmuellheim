import babel from "@rolldown/plugin-babel";
import { sentryTanstackStart } from "@sentry/tanstackstart-react/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react, { reactCompilerPreset } from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { defineConfig } from "vitest/config";
import tsconfigPaths from "vite-tsconfig-paths";
import { localAwsResourceEnvPlugin } from "./app/vite/localAwsResourceEnv.ts";

const isProd = process.env.CDK_ENVIRONMENT === "prod";
const isTest = process.env.VITEST === "true";

export default defineConfig({
  plugins: [
    tsconfigPaths(),
    localAwsResourceEnvPlugin(),
    ...(isTest
      ? []
      : [
          nitro({
            preset: "aws-lambda",
            entry: "./app/server/aws-lambda-sentry-entry.ts",
            awsLambda: {
              streaming: true,
            },
            traceDeps: ["@sentry/aws-serverless"],
            output: {
              publicDir: "app/.output/public",
              serverDir: "app/.output/server",
            },
            // Keep AWS SDK v3 packages external to avoid broken transformed chunks in Lambda runtime.
            rollupConfig: {
              external: [/^@aws-sdk\//],
            },
            rolldownConfig: {
              external: [/^@aws-sdk\//],
            },
            hooks: {
              "rollup:before"(nitroInstance, rollupConfig) {
                // Preset appends "-streaming" to the entry path; our custom entry already stream-wraps the handler.
                // Breaking Nitro preset changes are caught by scripts/verify-webapp-lambda-output.ts (CI + WebAppStack build).
                rollupConfig.input = nitroInstance.options.entry;
              },
            },
            publicAssets: [{ dir: "app/public", maxAge: 0 }],
            serverAssets: [
              { baseName: "fixture-seed", dir: "./app/public/fixture-seed" },
            ],
          }),
        ]),
    tanstackStart({ srcDirectory: "app/src" }),
    react(),
    ...(isTest
      ? []
      : [
          babel({ presets: [reactCompilerPreset()] }),
          sentryTanstackStart({
            org: "volleyballclub-mullheim-ev",
            project: "volleyball-website",
            sentryUrl: "https://de.sentry.io",
            authToken: process.env.SENTRY_AUTH_TOKEN,
            silent: !isProd,
          }),
        ]),
  ],
  build: {
    sourcemap: true,
  },
  server: {
    port: 3080,
  },
  publicDir: "app/public",
  test: {
    root: ".",
    silent: true,
    testTimeout: 30_000,
    include: ["**/*.test.ts", "**/*.test.tsx"],
    reporters:
      process.env.GITHUB_ACTIONS === "true"
        ? ["default", "github-actions"]
        : ["default"],
    env: {
      // Suppress jsii deprecation warnings from aws-cdk-lib
      JSII_DEPRECATED: "quiet",
      CONTENT_TABLE_NAME: "test-content-table",
      SAMS_TABLE_NAME: "test-sams-table",
      SOCIAL_TABLE_NAME: "test-social-table",
      APP_BASE_URL: "https://test.vcmuellheim.de",
    },
  },
});
