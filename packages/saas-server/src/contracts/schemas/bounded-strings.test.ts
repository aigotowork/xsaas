/// <reference types="vite/client" />

/** @aiPurpose Enforce bounded external inputs and discover API inputs directly from declared oRPC contracts. */
import { expect, test } from "vitest";
import { isContractProcedure, oc } from "@orpc/contract";

import { timestampString, z } from "@xsaas/saas-server/contracts/validation.ts";
import { emailWorkJobPayloadSchema } from "@xsaas/saas-server/modules/scheduler/jobs.ts";
// Declared operations are discovered independently of mounted roots and feature flags.
// Responses are excluded: only each procedure's original input schema is inspected.
const contractModules = import.meta.glob<Record<string, unknown>>([
  "../public/**/*.ts",
  "../admin/**/*.ts",
  "../authentication/**/*.ts",
  "../browser/**/*.ts",
  "!../**/*.d.ts",
  "!../**/*.test.ts",
  "!../**/*.spec.ts",
], { eager: true });

// Forms/actions, CMS service params and queued work remain input boundaries too.
const inputSchemaModules = import.meta.glob<Record<string, unknown>>([
  "./**/*.schema.ts", "../../modules/**/schemas/**/*.ts", "../../modules/billing/schemas/billing-checkout-recovery.ts",
  "../../modules/promotion/schemas/promotion-admin.ts", "../../modules/promotion/schemas/promotion-customer.ts", "./fields.ts",
  "!../../modules/api/schemas/**",
  "!../../modules/**/*.test.ts",
  "!../../modules/**/*.spec.ts",
  "!../../modules/**/*.d.ts",
  "!./**/*.test.ts",
  "!./**/*.spec.ts",
  "!./**/*.d.ts",
], { eager: true });
const serviceSchemaModules = import.meta.glob<Record<string, unknown>>(
  "../../modules/cms/entry/schemas.ts", { eager: true },
);

function discoverContractSchemas(value: unknown): {
  inputs: Record<string, z.ZodType>;
  outputs: Set<z.ZodType>;
} {
  const inputs: Record<string, z.ZodType> = {};
  const outputs = new Set<z.ZodType>();
  const seen = new Set<unknown>();
  function visit({ entry, path }: { entry: unknown; path: string }): void {
    if (entry === null || typeof entry !== "object" || seen.has(entry)) {
      return;
    }
    seen.add(entry);
    if (isContractProcedure(entry)) {
      const input: unknown = entry["~orpc"].inputSchema;
      if (!(input instanceof z.ZodType)) {
        throw new Error(`Unsupported or missing Zod input at ${path}`);
      }
      inputs[path] = input;
      const output: unknown = entry["~orpc"].outputSchema;
      if (output instanceof z.ZodType) {
        outputs.add(output);
      }
      return;
    }
    for (const [name, child] of Object.entries(entry)) {
      visit({ entry: child, path: path ? `${path} → ${name}` : name });
    }
  }
  visit({ entry: value, path: "" });
  return { inputs, outputs };
}

function hasMaximum(schema: z.core.$ZodType): boolean {
  if (schema instanceof z.ZodPipe) {
    return hasMaximum(schema.out);
  }
  return (schema._zod.def.checks ?? []).some((check) => check._zod.def.check === "max_length" || check._zod.def.check === "length_equals");
}

function collectUnbounded({ value, path, seen, found, boundedByPipe = false }: {
  value: unknown;
  path: string;
  seen: Map<unknown, boolean>;
  found: string[];
  boundedByPipe?: boolean;
}): void {
  if (value === null || typeof value !== "object" || (seen.has(value) && (!seen.get(value) || boundedByPipe))) {
    return;
  }
  seen.set(value, boundedByPipe);
  const visit = (child: unknown, suffix = "", bounded = false) => {
    collectUnbounded({ value: child, path: `${path}${suffix}`, seen, found, boundedByPipe: bounded });
  };
  if (!(value instanceof z.ZodType)) {
    // Entry bags are input surfaces too when spread into a schema.
    for (const [key, entry] of Object.entries(value)) {
      visit(entry, `.${key}`);
    }
    return;
  }
  if ((value instanceof z.ZodString || value instanceof z.ZodArray) && !boundedByPipe && !hasMaximum(value)) {
    found.push(`${path} (${value.type} with no maxLength)`);
  }
  if (value instanceof z.ZodObject) {
    for (const [key, entry] of Object.entries(value.shape)) {
      visit(entry, `.${key}`);
    }
  } else if (value instanceof z.ZodArray) {
    visit(value.element, "[]");
  } else if (value instanceof z.ZodRecord) {
    visit(value.keyType, "{key}");
    visit(value.valueType, "{value}");
  } else if (value instanceof z.ZodUnion) {
    for (const [index, option] of value.options.entries()) {
      visit(option, `|${index}`);
    }
  } else if (value instanceof z.ZodPipe) {
    // String normalization may precede its length check; the output bound still caps
    // the accepted field. Propagate it only along the pipe, never into nested fields.
    visit(value.in, "", boundedByPipe || hasMaximum(value.out));
    visit(value.out);
  } else if (value instanceof z.ZodOptional || value instanceof z.ZodNullable ||
    value instanceof z.ZodDefault || value instanceof z.ZodPrefault || value instanceof z.ZodCatch) {
    visit(value.unwrap(), "", boundedByPipe);
  } else if (value instanceof z.ZodIntersection) {
    visit(value.def.left);
    visit(value.def.right);
  } else if (value instanceof z.ZodTuple) {
    for (const [index, item] of value.def.items.entries()) {
      visit(item, `[${index}]`);
    }
    visit(value.def.rest, "[]");
  }
}

function unboundedFieldsIn({ modules, outputs = new Set<z.ZodType>() }: {
  modules: Record<string, Record<string, unknown>>;
  outputs?: ReadonlySet<z.ZodType>;
}): string[] {
  const found: string[] = [];
  const seen = new Map<unknown, boolean>();

  for (const [file, module] of Object.entries(modules)) {
    for (const [name, exported] of Object.entries(module)) {
      // Mixed schema modules also export response roots; operation inputs are checked separately.
      if (exported instanceof z.ZodType && outputs.has(exported)) {
        continue;
      }
      collectUnbounded({ value: exported, path: `${file} → ${name}`, seen, found });
    }
  }

  return found;
}

test("the walker actually rejects an unbounded string", () => {
  const found: string[] = [];

  collectUnbounded({
    value: z.object({ nested: z.object({ open: z.string() }) }),
    path: "probe",
    seen: new Map(),
    found,
  });

  expect(found).toEqual(["probe.nested.open (string with no maxLength)"]);
});

test("the walker accepts a bounded one", () => {
  const found: string[] = [];

  collectUnbounded({
    value: z.object({ closed: z.string().max(10) }),
    path: "probe",
    seen: new Map(),
    found,
  });

  expect(found).toEqual([]);
});

test("a reused bound remains effective when a consumer adds another pipe", () => {
  const found: string[] = [];

  collectUnbounded({
    value: z.object({
      bounded: z.string().max(40).check(timestampString()),
      unbounded: z.string().min(1).check(timestampString()),
    }),
    path: "probe",
    seen: new Map(),
    found,
  });

  expect(found).toEqual(["probe.unbounded (string with no maxLength)"]);
});

test("every form and action schema bounds its strings and arrays", () => {
  const { outputs } = discoverContractSchemas(contractModules);
  expect(unboundedFieldsIn({ modules: inputSchemaModules, outputs })).toEqual([]);
});

test("every CMS service param schema bounds its strings and arrays", () => {
  expect(unboundedFieldsIn({ modules: serviceSchemaModules })).toEqual([]);
});

test("every declared public, admin and browser operation input bounds its strings and arrays", () => {
  const { inputs } = discoverContractSchemas(contractModules);
  expect(Object.keys(inputs).length).toBeGreaterThan(0);
  for (const surface of ["public", "admin", "browser", "authentication"]) {
    expect(Object.keys(inputs).some((path) => path.startsWith(`../${surface}/`))).toBe(true);
  }
  expect(unboundedFieldsIn({ modules: { "contract inputs": inputs } })).toEqual([]);
});

test("queued email work bounds its strings and arrays", () => {
  expect(unboundedFieldsIn({ modules: { queue: { emailWorkJobPayloadSchema } } })).toEqual([]);
});

test("a newly declared nested operation is discovered without a schema registration", () => {
  const { inputs } = discoverContractSchemas({
    "future-contract.ts": {
      futureContract: { nested: {
        added: oc.input(z.object({ open: z.string(), items: z.array(z.string().max(10)) }))
          .output(z.object({ response: z.string() })),
      } },
    },
  });
  expect(Object.keys(inputs)).toEqual(["future-contract.ts → futureContract → nested → added"]);
  expect(unboundedFieldsIn({ modules: { inputs } })).toEqual([
    "inputs → future-contract.ts → futureContract → nested → added.open (string with no maxLength)",
    "inputs → future-contract.ts → futureContract → nested → added.items (array with no maxLength)",
  ]);
});

test("response schemas and duplicate exports do not become input surfaces", () => {
  const operation = oc.input(z.object({ bounded: z.string().max(10) }))
    .output(z.object({ response: z.string() }));
  const { inputs } = discoverContractSchemas({ operation, reexported: operation });
  expect(Object.keys(inputs)).toEqual(["operation"]);
  expect(unboundedFieldsIn({ modules: { inputs } })).toEqual([]);
});

test("mixed schema exports keep form inputs checked without treating declared responses as inputs", () => {
  const command = z.object({ bounded: z.string().max(10) });
  const response = z.object({ publishedAt: z.string(), items: z.array(z.string()) });
  const form = z.object({ draft: z.string() });
  const { outputs } = discoverContractSchemas({ operation: oc.input(command).output(response) });
  expect(unboundedFieldsIn({ modules: { mixed: { command, response, form } }, outputs })).toEqual([
    "mixed → form.draft (string with no maxLength)",
  ]);
});

test("a schema reused as both response and input still enforces its input bounds", () => {
  const shared = z.object({ open: z.string() });
  const { inputs } = discoverContractSchemas({ operation: oc.input(shared).output(shared) });
  expect(unboundedFieldsIn({ modules: { inputs } })).toEqual([
    "inputs → operation.open (string with no maxLength)",
  ]);
});

test("unsupported and missing procedure input schemas fail instead of disappearing", () => {
  expect(() => discoverContractSchemas({ missing: oc.output(z.string()) }))
    .toThrow("Unsupported or missing Zod input at missing");
  const standardSchema = {
    "~standard": { version: 1 as const, vendor: "probe", validate: (value: unknown) => ({ value }) },
  };
  expect(() => discoverContractSchemas({ unsupported: oc.input(standardSchema) }))
    .toThrow("Unsupported or missing Zod input at unsupported");
});


test("the walker checks wrapped arrays, record values and union alternatives", () => {
  const found: string[] = [];
  collectUnbounded({
    value: z.object({
      list: z.array(z.string().max(10)).optional(),
      record: z.record(z.string().max(10), z.string().nullable()),
      union: z.union([z.string().max(10), z.string()]),
    }), path: "probe", seen: new Map(), found,
  });
  expect(found).toEqual([
    "probe.list (array with no maxLength)",
    "probe.record{value} (string with no maxLength)",
    "probe.union|1 (string with no maxLength)",
  ]);
});

test("a bounded normalized pipe does not exempt an unbounded reuse of its input", () => {
  const source = z.string();
  const found: string[] = [];
  collectUnbounded({
    value: z.object({
      normalized: source.transform((value) => value.trim()).pipe(z.string().max(10)),
      open: source,
    }), path: "probe", seen: new Map(), found,
  });
  expect(found).toEqual(["probe.open (string with no maxLength)"]);
});
