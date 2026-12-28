/** @aiPurpose Pin CMS field wrapper, constraint and unsupported-type behavior at the native schema boundary. */
import { expect, test, vi } from "vitest";

import { z } from "@xsaas/saas-server/contracts/validation.ts";
import { zodSchemaToFieldConfigs } from "./zod-to-field-config";

test("CMS fields derive optionality, defaults, constraints and enum options from native schemas", () => {
  const fields = zodSchemaToFieldConfigs(z.object({
    displayName: z.string().trim().min(1).max(80).regex(/^[a-z]+$/),
    description: z.string().max(200).optional(),
    quantity: z.number().min(1).max(10).prefault(2),
    status: z.enum(["in-progress", "done"]).nullable(),
    publishedAt: z.coerce.date().optional(),
    visible: z.boolean().prefault(true),
  }));
  expect(fields).toEqual([
    expect.objectContaining({ name: "displayName", label: "Display Name", type: "string", required: true, validation: { minLength: 1, maxLength: 80, pattern: "^[a-z]+$" } }),
    expect.objectContaining({ name: "description", type: "textarea", required: false, validation: { maxLength: 200 } }),
    expect.objectContaining({ name: "quantity", type: "number", required: false, defaultValue: 2, validation: { min: 1, max: 10 } }),
    expect.objectContaining({ name: "status", type: "select", required: false, options: [{ label: "In progress", value: "in-progress" }, { label: "Done", value: "done" }] }),
    expect.objectContaining({ name: "publishedAt", type: "date", required: false }),
    expect.objectContaining({ name: "visible", type: "boolean", required: false, defaultValue: true }),
  ]);
});

test("a non-object collection schema has no editable fields", () => {
  expect(zodSchemaToFieldConfigs(z.string())).toEqual([]);
});

test("nested wrappers retain the inner default and final regex without adding empty validation", () => {
  const fields = zodSchemaToFieldConfigs(z.object({
    nested: z.string().regex(/^first/).regex(/last$/).default("inner").nullable().optional().prefault("outer"),
    short: z.string().max(100),
    long: z.string().max(101),
    unboundedNumber: z.number(),
    plain: z.string(),
  }));
  expect(fields).toEqual([
    { name: "nested", label: "Nested", type: "string", required: false, defaultValue: "inner", validation: { pattern: "last$" } },
    { name: "short", label: "Short", type: "string", required: true, defaultValue: undefined, validation: { maxLength: 100 } },
    { name: "long", label: "Long", type: "textarea", required: true, defaultValue: undefined, validation: { maxLength: 101 } },
    { name: "unboundedNumber", label: "Unbounded Number", type: "number", required: true, defaultValue: undefined, validation: { min: -Infinity, max: Infinity } },
    { name: "plain", label: "Plain", type: "string", required: true, defaultValue: undefined },
  ]);
});

test("unsupported fields warn once and leave supported field ordering intact", () => {
  const warning = vi.spyOn(console, "warn").mockImplementation(() => {});
  try {
    const fields = zodSchemaToFieldConfigs(z.object({
      first: z.boolean(),
      unsupported: z.array(z.string()).optional(),
      last: z.date(),
    }));
    expect(fields.map(({ name }) => name)).toEqual(["first", "last"]);
    expect(warning).toHaveBeenCalledExactlyOnceWith('Unsupported Zod type for field "unsupported":', "array");
  } finally {
    warning.mockRestore();
  }
});
