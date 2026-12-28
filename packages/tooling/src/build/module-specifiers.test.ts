import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, test } from "vitest";

import { withModuleSpecifierReader } from "./module-specifiers.ts";

const directories: string[] = [];

afterEach(() => {
  for (const directory of directories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("runtime scans retain value, mixed, side-effect and lazy edges while erasing explicit type syntax", () => {
  const file = fixture(`
import type { Shape } from "library/type-import";
import { type InlineShape } from "library/inline-type-import";
import { type Shape, value } from "library/mixed-import";
import Default, { type Shape } from "library/default-import";
import {} from "library/empty-import";
import "library/side-effect";
export type { Shape } from "library/type-export";
export { type Shape } from "library/inline-type-export";
export { type Shape, value } from "library/mixed-export";
export * from "library/star-export";
import type TypeLegacy = require("library/type-equals");
import ValueLegacy = require("library/value-equals");
type Query = import("library/type-query").Shape;
type QueryOf = typeof import("library/typeof-query");
const lazy = import("library/dynamic");
const template = import(\`library/template\`);
declare module "library/augmentation" { interface Extension {} }
// import { fake } from "library/comment";
const prose = 'import("library/prose")';
`);

  const runtime = withModuleSpecifierReader({ runtimeOnly: true, read: (read) => read(file) });
  expect(runtime.toSorted()).toEqual([
    "library/mixed-import", "library/default-import", "library/empty-import", "library/side-effect",
    "library/mixed-export", "library/star-export", "library/value-equals", "library/dynamic", "library/template",
  ].toSorted());

  const complete = withModuleSpecifierReader((read) => read(file));
  expect(complete).toEqual(expect.arrayContaining([
    ...runtime, "library/type-import", "library/inline-type-import", "library/type-export",
    "library/inline-type-export", "library/type-equals", "library/type-query", "library/typeof-query", "library/augmentation",
  ]));
  expect(complete).not.toContain("library/comment");
  expect(complete).not.toContain("library/prose");
});

test("a type import never hides a value import of the same package subpath", () => {
  const file = fixture(`
import type { Shape } from "library/shared";
import { value } from "library/shared";
`);
  const runtime = withModuleSpecifierReader({ runtimeOnly: true, read: (read) => read(file) });
  expect(runtime).toEqual(["library/shared"]);
});

function fixture(source: string): string {
  const directory = mkdtempSync(join(tmpdir(), "xsaas-module-specifiers-"));
  directories.push(directory);
  const file = join(directory, "fixture.ts");
  writeFileSync(file, source);
  return file;
}
