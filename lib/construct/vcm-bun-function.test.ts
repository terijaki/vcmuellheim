import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import * as cdk from "aws-cdk-lib";
import { Template } from "aws-cdk-lib/assertions";
import { BUN_LAMBDA_WRITABLE_ENV } from "@lib/buntime/lambda-env";
import { createTestApp } from "../test-helpers";
import { VcmBunFunction } from "./vcm-bun-function";

function createTemplate(
  props?: Partial<ConstructorParameters<typeof VcmBunFunction>[2]>,
) {
  const app = createTestApp();
  const stack = new cdk.Stack(app, "TestStack");
  new VcmBunFunction(stack, "TestFn", {
    namespace: "media",
    name: "bun-image-processor",
    entry: "lambda/content/image-processor.ts",
    ...props,
  });
  return Template.fromStack(stack);
}

beforeEach(() => {
  process.env.CDK_ENVIRONMENT = "dev";
  process.env.CDK_BRANCH_OVERWRITE = "main";
});

afterEach(() => {
  Reflect.deleteProperty(process.env, "CDK_ENVIRONMENT");
  Reflect.deleteProperty(process.env, "CDK_BRANCH_OVERWRITE");
});

describe("VcmBunFunction", () => {
  it("defaults to layer mode on provided.al2023 with a Bun layer reference", () => {
    const template = createTemplate();
    template.resourceCountIs("AWS::Lambda::Function", 1);
    template.hasResourceProperties("AWS::Lambda::Function", {
      FunctionName: "vcm-bun-image-processor-dev",
      Runtime: "provided.al2023",
      Architectures: ["x86_64"],
      Handler: "index.handler",
    });

    const functions = template.findResources("AWS::Lambda::Function");
    const fn = Object.values(functions)[0]!;
    const layers = (fn.Properties as { Layers?: unknown[] }).Layers ?? [];
    expect(layers).toHaveLength(1);
  });

  it("compile mode uses Handler bootstrap with no Layers", () => {
    const template = createTemplate({ bundleMode: "compile" });
    template.hasResourceProperties("AWS::Lambda::Function", {
      FunctionName: "vcm-bun-image-processor-dev",
      Runtime: "provided.al2023",
      Architectures: ["x86_64"],
      Handler: "bootstrap",
    });

    const functions = template.findResources("AWS::Lambda::Function");
    const fn = Object.values(functions)[0]!;
    expect((fn.Properties as { Layers?: unknown[] }).Layers ?? []).toHaveLength(
      0,
    );
  });

  it("creates a log group with the expected name", () => {
    const template = createTemplate();
    template.hasResourceProperties("AWS::Logs::LogGroup", {
      LogGroupName: "/vcm/dev/media/bun-image-processor",
      RetentionInDays: 7,
    });
  });

  it("sets writable temp paths for the Bun runtime on Lambda", () => {
    const template = createTemplate();
    template.hasResourceProperties("AWS::Lambda::Function", {
      Environment: {
        Variables: BUN_LAMBDA_WRITABLE_ENV,
      },
    });
  });

  it("keeps writable Bun cache paths in compile mode", () => {
    const template = createTemplate({ bundleMode: "compile" });
    template.hasResourceProperties("AWS::Lambda::Function", {
      Environment: {
        Variables: BUN_LAMBDA_WRITABLE_ENV,
      },
    });
  });

  it("does not let caller environment override writable Bun cache paths", () => {
    const template = createTemplate({
      environment: {
        HOME: "/var/task",
        TMPDIR: "/var/task",
        BUN_RUNTIME_TRANSPILER_CACHE_PATH: "/var/task",
      },
    });
    template.hasResourceProperties("AWS::Lambda::Function", {
      Environment: {
        Variables: BUN_LAMBDA_WRITABLE_ENV,
      },
    });
  });

  it("applies custom timeout and memory", () => {
    const template = createTemplate({
      timeout: cdk.Duration.minutes(5),
      memorySize: 1024,
    });
    template.hasResourceProperties("AWS::Lambda::Function", {
      Timeout: 300,
      MemorySize: 1024,
    });
  });
});
