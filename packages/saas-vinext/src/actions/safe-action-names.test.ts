/// <reference types="vite/client" />

import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { AnyContractProcedure } from "@orpc/contract";
import { expect, test } from "vitest";

import { adminContractDomains, browserContractDomains, publicContractDomains } from "@xsaas/app/server/contracts.ts";
import { resolveApplicationContext } from "@xsaas/tooling/application/context.mjs";

const generatedDirectory = path.join(resolveApplicationContext().generatedRoot, "actions");
const generatedSources = Object.fromEntries(readdirSync(generatedDirectory)
  .filter((name) => name.endsWith(".ts"))
  .map((name) => [name, readFileSync(path.join(generatedDirectory, name), "utf8")]));

// Contracts own Action admission and identity; generated wrappers expose those exact names.
const surfaces: Record<string, { contract: Record<string, AnyContractProcedure> }>[] = [
  publicContractDomains, adminContractDomains, browserContractDomains,
];
const declarations = surfaces
  .map((domains) => Object.values(domains).flatMap(({ contract }) =>
    Object.values(contract).flatMap((procedure) => {
      const { route, meta } = procedure["~orpc"];
      return meta.serverAction === false ? [] : [{
        file: `${meta.serverAction}.ts`,
        operationId: route.operationId,
        actionName: `${route.operationId}Action`,
      }];
    }),
  ));

test("every admitted operation has exactly its generated Action export", () => {
  for (const surface of declarations) {
    expect(surface.length).toBeGreaterThan(0);
  }
  const expected = declarations.flat().map(({ file, operationId, actionName }) => {
    expect(operationId).toBeTruthy();
    return `${file}:${actionName}`;
  });
  const actual = Object.entries(generatedSources)
    .flatMap(([file, source]) => [...source.matchAll(/export async function ([\w$]+)\(/g)]
      .map(([, name]) => `${file}:${name}`));

  expect(actual.sort()).toEqual(expected.sort());
});

test("Actions do not bypass contract identity with copied manual metadata", () => {
  // Read source bytes directly; importing every raw source makes Vite transform the entire tree.
  const sourceDirectory = fileURLToPath(new URL("../", import.meta.url));
  const manual = readdirSync(sourceDirectory, { recursive: true, encoding: "utf8" })
    .filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file))
    .filter((file) => /= actionClient\b(?!\s*\.use)/.test(readFileSync(path.join(sourceDirectory, file), "utf8")));

  expect(manual).toEqual([]);
});

test("every contract Action name is globally unique", () => {
  const seen = new Map<string, string>();
  const duplicates = declarations.flat().filter(({ file, actionName }) => {
    const first = seen.get(actionName);
    seen.set(actionName, first ?? file);

    return first !== undefined;
  });

  expect(duplicates).toEqual([]);
});
