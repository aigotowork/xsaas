import { resolveApplicationContext } from "@xsaas/tooling/application/context.mjs";
import { readdirSync, readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, test, vi } from "vitest";

import { mapInBatches } from "@xsaas/saas-server/runtime/utils/async/map-in-batches.ts";
import { translateValidationKey } from "./validation-messages";

const SOURCE_READ_BATCH_SIZE = 32;

describe("translateValidationKey", () => {
  test("translates a keyed message with encoded params", () => {
    const fakeT = vi.fn(() => "Must be at least 6 characters");

    const result = translateValidationKey(fakeT, 'Validation.minLength {"min":6}');

    expect(fakeT).toHaveBeenCalledWith("minLength", { min: 6 });
    expect(result).toBe("Must be at least 6 characters");
  });

  test("translates a keyed message without params", () => {
    const fakeT = vi.fn(() => "This field is required");

    const result = translateValidationKey(fakeT, "Validation.required");

    expect(fakeT).toHaveBeenCalledWith("required", undefined);
    expect(result).toBe("This field is required");
  });

  test("returns non-keyed raw messages unchanged", () => {
    const fakeT = vi.fn();

    const result = translateValidationKey(fakeT, "Some raw text");

    expect(fakeT).not.toHaveBeenCalled();
    expect(result).toBe("Some raw text");
  });

  test("returns undefined input unchanged", () => {
    const fakeT = vi.fn();

    const result = translateValidationKey(fakeT, undefined);

    expect(fakeT).not.toHaveBeenCalled();
    expect(result).toBeUndefined();
  });
});

describe("schema validation messages", () => {
  test("do not hard-code bare validation message keys", () => {
    const schemasDirectory = fileURLToPath(new URL("./schemas", import.meta.url));
    const schemaFiles = listSchemaFiles(schemasDirectory);
    const violations = schemaFiles.flatMap((filePath) => {
      const source = readFileSync(filePath, "utf8");

      return [...source.matchAll(/["']Validation\./g)].map((match) =>
        `${relative(schemasDirectory, filePath)}:${lineNumberForIndex(source, match.index ?? 0)}`
      );
    });

    expect(violations).toEqual([]);
  });

  test("referenced validation message keys exist in every locale", async () => {
    const sourceDirectory = fileURLToPath(new URL("..", import.meta.url));
    const references = await mapInBatches({
      items: listSourceFiles(sourceDirectory),
      batchSize: SOURCE_READ_BATCH_SIZE,
      fn: async (filePath) => {
        const source = await readFile(filePath, "utf8");

        return [...source.matchAll(/\b(?:validationKey|encodeValidationMessage)\(\s*["']([^"']+)["']/g)].map(
          (match) => match[1]
        );
      },
    });
    const validationKeys = new Set(references.flat());
    const catalogsDirectory = join(resolveApplicationContext().appRoot, "messages");
    const missingKeys = readdirSync(catalogsDirectory, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .flatMap(({ name: locale }) => {
        const messages = JSON.parse(readFileSync(join(catalogsDirectory, locale, "client/validation.json"), "utf8"));
        const localizedKeys = new Set(Object.keys(messages.Client.Validation));
        return [...validationKeys].filter((key) => !localizedKeys.has(key)).map((key) => `${locale}:${key}`);
      });

    expect(missingKeys).toEqual([]);
  });
});

function listSchemaFiles(directory: string): string[] {
  return listFiles({ directory, shouldInclude: (fileName) => fileName.endsWith(".schema.ts") });
}

function listSourceFiles(directory: string): string[] {
  return listFiles({ directory, shouldInclude: (fileName) => /\.(?:ts|tsx)$/.test(fileName) });
}

function listFiles({ directory, shouldInclude }: { directory: string; shouldInclude: (fileName: string) => boolean }): string[] {
  return readdirSync(directory, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && shouldInclude(entry.name))
    .map((entry) => join(entry.parentPath, entry.name));
}

function lineNumberForIndex(source: string, index: number) {
  return source.slice(0, index).split("\n").length;
}
