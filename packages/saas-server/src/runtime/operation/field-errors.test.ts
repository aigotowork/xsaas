import { describe, expect, test } from "vitest";

import { z } from "@xsaas/saas-server/contracts/validation.ts";
import { FIELD_ERROR_CODES, toFieldError } from "@xsaas/saas-server/runtime/operation/field-errors.ts";

// Real Zod failures pin the public machine vocabulary independently of message copy.
function fieldErrorsFor({
  schema,
  input,
  target = "json",
}: {
  schema: z.ZodType;
  input: unknown;
  target?: string;
}) {
  const result = schema.safeParse(input, { reportInput: true });

  return (result.error?.issues ?? []).map((issue) =>
    toFieldError({ issue, target }),
  );
}

describe("codes", () => {
  test("an absent key is required, not a type mismatch", () => {
    const errors = fieldErrorsFor({ schema: z.object({ name: z.string() }), input: {} });

    expect(errors).toEqual([{ in: "body", pointer: "/name", code: "required" }]);
  });

  test("a wrong-typed value reports the type it expected", () => {
    const errors = fieldErrorsFor({ schema: z.object({ name: z.string() }), input: { name: 2 } });

    expect(errors).toEqual([
      { in: "body", pointer: "/name", code: "invalid_type", params: { expected: "string" } },
    ]);
  });

  // Container names match the JSON Schema vocabulary.
  test("container types report lowercased JSON Schema type names", () => {
    const errors = fieldErrorsFor({
      schema: z.object({ tags: z.array(z.string()) }),
      input: { tags: "one" },
    });

    expect(errors[0]?.params).toEqual({ expected: "array" });
  });

  test("a bound reports the limit it violated", () => {
    const schema = z.object({ name: z.string().min(2).max(4) });

    expect(fieldErrorsFor({ schema, input: { name: "a" } })).toEqual([
      { in: "body", pointer: "/name", code: "min_length", params: { min: 2 } },
    ]);
    expect(fieldErrorsFor({ schema, input: { name: "abcde" } })).toEqual([
      { in: "body", pointer: "/name", code: "max_length", params: { max: 4 } },
    ]);
  });

  test("a numeric range reports its bound", () => {
    const schema = z.object({ days: z.number().min(1).max(365) });

    expect(fieldErrorsFor({ schema, input: { days: 0 } })[0]).toEqual({
      in: "body",
      pointer: "/days",
      code: "min_value",
      params: { min: 1 },
    });
    expect(fieldErrorsFor({ schema, input: { days: 999 } })[0]?.params).toEqual({ max: 365 });
  });

  test("a value outside an enumeration is invalid_value, not invalid_type", () => {
    const errors = fieldErrorsFor({
      schema: z.object({ scope: z.enum(["read", "write"]) }),
      input: { scope: "admin" },
    });

    expect(errors).toEqual([{ in: "body", pointer: "/scope", code: "invalid_value" }]);
  });

  test("a format rule names the format", () => {
    const errors = fieldErrorsFor({
      schema: z.object({ email: z.string().email() }),
      input: { email: "nope" },
    });

    expect(errors).toEqual([
      { in: "body", pointer: "/email", code: "invalid_format", params: { format: "email" } },
    ]);
  });

  test("an integer refinement reads as a type to the caller", () => {
    const errors = fieldErrorsFor({
      schema: z.object({ days: z.number().int() }),
      input: { days: 1.5 },
    });

    expect(errors[0]).toEqual({
      in: "body",
      pointer: "/days",
      code: "invalid_type",
      params: { expected: "integer" },
    });
  });

  // A custom refinement carries no vocabulary a client could have been told about in advance.
  test("a custom check degrades to the generic refusal", () => {
    const errors = fieldErrorsFor({
      schema: z.object({ name: z.string().refine((value) => value !== "taken") }),
      input: { name: "taken" },
    });

    expect(errors[0]?.code).toBe("invalid_value");
  });

  test("every emitted code is in the published vocabulary", () => {
    const schemas: { schema: z.ZodType; input: unknown }[] = [
      { schema: z.object({ a: z.string() }), input: {} },
      { schema: z.object({ a: z.string() }), input: { a: 1 } },
      { schema: z.object({ a: z.string().min(2) }), input: { a: "x" } },
      { schema: z.object({ a: z.string().max(1) }), input: { a: "xx" } },
      { schema: z.object({ a: z.number().min(2) }), input: { a: 1 } },
      { schema: z.object({ a: z.number().max(1) }), input: { a: 2 } },
      { schema: z.object({ a: z.enum(["x"]) }), input: { a: "y" } },
      { schema: z.object({ a: z.string().email() }), input: { a: "y" } },
    ];

    const codes = schemas.flatMap((each) => fieldErrorsFor(each)).map((error) => error.code);

    expect(codes.length).toBe(schemas.length);
    for (const code of codes) {
      expect(FIELD_ERROR_CODES).toContain(code);
    }
  });
});

describe("location", () => {
  test("a nested value is addressed by JSON Pointer", () => {
    const errors = fieldErrorsFor({
      schema: z.object({ owner: z.object({ email: z.string() }) }),
      input: { owner: { email: 1 } },
    });

    expect(errors[0]?.pointer).toBe("/owner/email");
  });

  test("an array element is addressed by its index", () => {
    const errors = fieldErrorsFor({
      schema: z.object({ scopes: z.array(z.enum(["read"])) }),
      input: { scopes: ["read", "write"] },
    });

    expect(errors[0]?.pointer).toBe("/scopes/1");
  });

  test("a rejected payload with no path addresses the whole document", () => {
    const errors = fieldErrorsFor({ schema: z.object({ a: z.string() }), input: "not an object" });

    expect(errors[0]).toEqual({
      in: "body",
      pointer: "",
      code: "invalid_type",
      params: { expected: "object" },
    });
  });

  // RFC 6901 reserves `~` and `/` inside a reference token.
  test("reserved characters in a key are escaped", () => {
    const errors = fieldErrorsFor({
      schema: z.object({ "a/b~c": z.string() }),
      input: { "a/b~c": 1 },
    });

    expect(errors[0]?.pointer).toBe("/a~1b~0c");
  });

  test("the validator target becomes the OpenAPI parameter location", () => {
    const schema = z.object({ teamId: z.string() });

    expect(fieldErrorsFor({ schema, input: {}, target: "param" })[0]?.in).toBe("path");
    expect(fieldErrorsFor({ schema, input: {}, target: "query" })[0]?.in).toBe("query");
    expect(fieldErrorsFor({ schema, input: {}, target: "header" })[0]?.in).toBe("header");
  });
});


describe("Zod issue boundaries", () => {
  test("array bounds retain the published length codes", () => {
    const schema = z.object({ ids: z.array(z.string()).min(1).max(2) });
    expect(fieldErrorsFor({ schema, input: { ids: [] } })[0]).toMatchObject({ code: "min_length", params: { min: 1 } });
    expect(fieldErrorsFor({ schema, input: { ids: ["a", "b", "c"] } })[0]).toMatchObject({ code: "max_length", params: { max: 2 } });
  });

  test("null remains a type mismatch while undefined remains required", () => {
    const schema = z.object({ name: z.string() });
    expect(fieldErrorsFor({ schema, input: { name: null } })[0]?.code).toBe("invalid_type");
    expect(fieldErrorsFor({ schema, input: { name: undefined } })[0]?.code).toBe("required");
  });

  test("absent enum and literal fields remain required", () => {
    const schema = z.object({ scope: z.enum(["read", "write"]), kind: z.literal("team") });
    expect(fieldErrorsFor({ schema, input: {} })).toEqual([
      { in: "body", pointer: "/scope", code: "required" },
      { in: "body", pointer: "/kind", code: "required" },
    ]);
  });

  test("optional and nullable values do not emit errors", () => {
    const schema = z.object({ name: z.string().nullish() });
    expect(fieldErrorsFor({ schema, input: {} })).toEqual([]);
    expect(fieldErrorsFor({ schema, input: { name: null } })).toEqual([]);
  });

  test("datetime and regex formats keep their stable names", () => {
    expect(fieldErrorsFor({ schema: z.string().datetime(), input: "bad" })[0]?.params).toEqual({ format: "iso_timestamp" });
    expect(fieldErrorsFor({ schema: z.string().regex(/^a$/), input: "bad" })[0]?.params).toEqual({ format: "regex" });
  });

  test("strict object and union refusals use the generic stable code", () => {
    expect(fieldErrorsFor({ schema: z.strictObject({}), input: { extra: true } })[0]?.code).toBe("invalid_value");
    expect(fieldErrorsFor({ schema: z.union([z.literal("a"), z.literal("b")]), input: "c" })[0]?.code).toBe("invalid_value");
  });

  test("neither localized message nor rejected input is serialized", () => {
    const input = "private-value";
    const errors = fieldErrorsFor({ schema: z.string().max(1, "localized private message"), input });
    expect(errors).toEqual([{ in: "body", pointer: "", code: "max_length", params: { max: 1 } }]);
    expect(JSON.stringify(errors)).not.toContain(input);
  });

  test("bounds outside the numeric and length vocabulary remain generic", () => {
    expect(fieldErrorsFor({ schema: z.bigint().min(2n), input: 1n })).toEqual([{ in: "body", pointer: "", code: "invalid_value" }]);
    expect(fieldErrorsFor({ schema: z.date().min(new Date("2026-01-01")), input: new Date("2025-01-01") })).toEqual([{ in: "body", pointer: "", code: "invalid_value" }]);
    expect(fieldErrorsFor({ schema: z.set(z.string()).min(2), input: new Set(["one"]) })).toEqual([{ in: "body", pointer: "", code: "invalid_value" }]);
  });
});
