import { Buffer } from "node:buffer";
import { fileURLToPath } from "node:url";
import { build } from "vite";
import { expect, test } from "vitest";
import { generatedModuleSource } from "@xsaas/tooling/build/generated-module.ts";
import { configSourceBuildInputs } from "@xsaas/tooling/build/config-source-inputs.mjs";

import type { ConfigEnvironment } from "../contracts.ts";

test("retains build-injected public inputs when runtime process env is empty", async () => {
  const inputs = {
    NEXT_PUBLIC_TURNSTILE_SITE_KEY: "build-public-turnstile",
    NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: "build-public-stripe",
    NEXT_PUBLIC_SITE_URL: "https://build.example.com",
  };
  const definitions: Record<string, string> = { "process.env": "{}" };
  for (const [name, value] of Object.entries(inputs)) {
    definitions[`process.env.${name}`] = JSON.stringify(value);
  }
  const plan = configSourceBuildInputs({ entry: fileURLToPath(new URL("../source.ts", import.meta.url)), definitions });
  const result = await build(plan.vite);
  const output = Array.isArray(result) ? result[0] : result;
  if (!output || !("output" in output)) {
    throw new Error("Expected one in-memory source compilation");
  }
  const entry = output.output.find((chunk) => chunk.type === "chunk" && chunk.isEntry);
  if (!entry || entry.type !== "chunk") {
    throw new Error("Missing compiled source adapter");
  }
  const code = generatedModuleSource({ code: entry.code, imports: [] });
  const compiled: { readConfigEnvironment: () => ConfigEnvironment } = await import(/* @vite-ignore */ `data:text/javascript;base64,${Buffer.from(code).toString("base64")}`);
  expect(compiled.readConfigEnvironment()).toMatchObject({ ...inputs, NEXT_PUBLIC_SITE_URL: "https://worker.example.com" });
});
