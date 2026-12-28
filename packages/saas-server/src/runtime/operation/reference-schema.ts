/** @aiPurpose Interpret OpenAPI schemas as bounded field rows and payload examples for the API reference. */
import { asSchemaObject } from "@xsaas/saas-server/runtime/operation/openapi-walk.ts";

/** Nested schemas stop expanding here; deeper shapes stay in the JSON example instead. */
const MAX_FIELD_DEPTH = 3;
/** Guards the example builder against a pathological (or accidentally recursive) schema. */
const MAX_EXAMPLE_DEPTH = 6;
const UNKNOWN_TYPE_LABEL = "unknown";
const ARRAY_ITEM_KEY_SUFFIX = "[]";
/** The single entry a map-shaped object (`additionalProperties`) is illustrated with. */
const ADDITIONAL_PROPERTY_EXAMPLE_KEY = "key";
/** `typeof` results a literal is labelled by directly; anything else is unknown. */
const LITERAL_TYPE_LABELS = ["boolean", "number", "object", "string"] as const;

// Placeholder values keyed by JSON Schema `format`, so an example reads like a real payload rather
// than like the word "string" repeated.
const EXAMPLE_BY_FORMAT: Record<string, string> = {
  email: "user@example.com",
  uri: "https://example.com",
  url: "https://example.com",
  "date-time": "2026-01-01T00:00:00.000Z",
  date: "2026-01-01",
  uuid: "00000000-0000-0000-0000-000000000000",
};

// Rendered as-is next to a field; technical tokens, so they stay untranslated like the schema.
const NUMERIC_CONSTRAINT_KEYS = [
  "minLength",
  "maxLength",
  "minimum",
  "maximum",
  "minItems",
  "maxItems",
] as const;

// Ordered: the first bound a schema states decides the example. An exclusive bound is itself an
// invalid value, so `step` moves one off it.
const NUMERIC_EXAMPLE_BOUNDS = [
  { key: "minimum", round: Math.ceil, step: 0 },
  { key: "exclusiveMinimum", round: Math.floor, step: 1 },
  { key: "maximum", round: Math.floor, step: 0 },
  { key: "exclusiveMaximum", round: Math.ceil, step: -1 },
] as const;

/** @aiPurpose Describe one bounded OpenAPI field row for the API reference. @aiUsage Consumed by the server-rendered field table through `reference-model.ts`. */
export interface SchemaFieldView {
  /** React identity, unique within one rendered list; never rendered. */
  key: string;
  /** The token the row shows: a body field's dotted path, `role.name`, `scopes[]`. */
  label: string;
  /** Nesting level, for indentation only. */
  depth: number;
  typeLabel: string;
  required: boolean;
  nullable: boolean;
  description: string | null;
  /** `maxLength 100`, `format: email`, `default: true` — shown as code chips. */
  constraints: string[];
  enumValues: string[];
}

/** @aiPurpose Describe a request/response schema projection and its illustrative example. @aiUsage Consumed by API operation views; this private module owns its fields. */
export interface SchemaView {
  /** Label for the payload as a whole: `object`, `object[]`, `string`. */
  typeLabel: string;
  contentType: string;
  fields: SchemaFieldView[];
  example: unknown;
}

function isNullSchema(schema: Record<string, unknown>): boolean {
  return schema.type === "null";
}

interface ResolvedSchema {
  schema: Record<string, unknown> | null;
  nullable: boolean;
  /** Branch labels when a union has more than one non-null member. */
  unionLabels: string[];
}

// OpenAPI 3.1 spells "nullable" three ways: `anyOf`/`oneOf` with a null branch, or `type` as an
// array. All three must collapse to one field row plus a nullable flag, or every optional column
// in the docs would read as an unexplained union.
/** @aiPurpose Resolve OpenAPI union/null representations into one displayable schema. @aiUsage Call from this module or the adjacent API reference composer. */
export function resolveSchema(input: unknown): ResolvedSchema {
  const schema = asSchemaObject(input);

  if (!schema) {
    return { schema: null, nullable: false, unionLabels: [] };
  }

  if (Array.isArray(schema.type)) {
    const types = schema.type.filter((type): type is string => typeof type === "string");
    const concrete = types.filter((type) => type !== "null");

    return {
      schema: { ...schema, type: concrete[0] },
      nullable: types.length !== concrete.length,
      unionLabels: concrete.length > 1 ? concrete : [],
    };
  }

  const union = Array.isArray(schema.anyOf)
    ? schema.anyOf
    : Array.isArray(schema.oneOf)
      ? schema.oneOf
      : null;

  if (!union) {
    return { schema, nullable: false, unionLabels: [] };
  }

  const branches = union
    .map(asSchemaObject)
    .filter((branch): branch is Record<string, unknown> => branch !== null);
  const concrete = branches.filter((branch) => !isNullSchema(branch));
  const nullable = concrete.length !== branches.length;

  if (concrete.length === 1) {
    const resolved = resolveSchema(concrete[0]);

    return { ...resolved, nullable: nullable || resolved.nullable };
  }

  return {
    schema: concrete[0] ?? null,
    nullable,
    unionLabels: concrete.map((branch) => typeLabelFor(branch)),
  };
}

function literalTypeLabel(value: unknown): string {
  if (value === null) {
    return "null";
  }
  if (Array.isArray(value)) {
    return "array";
  }

  const literalType = typeof value;
  return LITERAL_TYPE_LABELS.some((label) => label === literalType)
    ? literalType
    : UNKNOWN_TYPE_LABEL;
}

function additionalPropertiesTypeLabel(schema: Record<string, unknown>): string | null {
  const additionalProperties = asSchemaObject(schema.additionalProperties);
  if (additionalProperties) {
    return `object<string, ${typeLabelFor(additionalProperties)}>`;
  }

  return schema.additionalProperties === true ? "object<string, unknown>" : null;
}

/** @aiPurpose Render a concise label for an OpenAPI schema type. @aiUsage Use when building field or parameter rows. */
export function typeLabelFor(input: unknown): string {
  const { schema, unionLabels } = resolveSchema(input);

  if (unionLabels.length > 1) {
    return unionLabels.join(" | ");
  }
  if (!schema) {
    return UNKNOWN_TYPE_LABEL;
  }

  // Before the const branch: a typed array with a const value still reads as `T[]`, not `array`.
  if (schema.type === "array") {
    return `${typeLabelFor(schema.items)}${ARRAY_ITEM_KEY_SUFFIX}`;
  }

  if (schema.const !== undefined) {
    return literalTypeLabel(schema.const);
  }

  if (schema.type === "object") {
    return additionalPropertiesTypeLabel(schema) ?? "object";
  }

  return typeof schema.type === "string" ? schema.type : UNKNOWN_TYPE_LABEL;
}

// An array of enums states its values on the item schema, so a `string[]` column still lists them.
function enumValuesFor(schema: Record<string, unknown>): string[] {
  const items = asSchemaObject(schema.items);
  const values = Array.isArray(schema.enum)
    ? schema.enum
    : items && Array.isArray(items.enum)
      ? items.enum
      : [];

  return values.map((value) => String(value));
}

/** @aiPurpose Project supported schema constraints into display tokens. @aiUsage Use for API reference field and parameter rows. */
export function constraintsFor(schema: Record<string, unknown>): string[] {
  const constraints: string[] = [];

  if (typeof schema.format === "string") {
    constraints.push(`format: ${schema.format}`);
  }

  for (const key of NUMERIC_CONSTRAINT_KEYS) {
    if (typeof schema[key] === "number") {
      constraints.push(`${key} ${schema[key]}`);
    }
  }

  if (typeof schema.pattern === "string") {
    constraints.push(`pattern: ${schema.pattern}`);
  }
  if (schema.default !== undefined) {
    constraints.push(`default: ${JSON.stringify(schema.default)}`);
  }
  if (schema.const !== undefined) {
    constraints.push(`const: ${JSON.stringify(schema.const)}`);
  }

  return constraints;
}

/** The object whose properties become field rows: the schema itself, or an array's item schema. */
function expandableObject(schema: Record<string, unknown>): Record<string, unknown> | null {
  if (schema.type === "array") {
    const items = resolveSchema(schema.items).schema;

    return items && asSchemaObject(items.properties) ? items : null;
  }

  return asSchemaObject(schema.properties) ? schema : null;
}

function toFieldView({
  name,
  rawField,
  depth,
  prefix,
  isRequired,
}: {
  name: string;
  rawField: unknown;
  depth: number;
  prefix: string;
  isRequired: boolean;
}): SchemaFieldView {
  const { schema: field, nullable, unionLabels } = resolveSchema(rawField);

  const path = `${prefix}${name}`;

  return {
    key: path,
    label: path,
    depth,
    typeLabel: unionLabels.length > 1 ? unionLabels.join(" | ") : typeLabelFor(rawField),
    required: isRequired,
    nullable,
    description: field && typeof field.description === "string" ? field.description : null,
    constraints: field ? constraintsFor(field) : [],
    enumValues: field ? enumValuesFor(field) : [],
  };
}

function collectFields({
  schema,
  depth,
  prefix,
  into,
}: {
  schema: Record<string, unknown>;
  depth: number;
  prefix: string;
  into: SchemaFieldView[];
}): void {
  const properties = asSchemaObject(schema.properties);
  if (!properties) {
    return;
  }

  const required = Array.isArray(schema.required) ? schema.required.map(String) : [];

  for (const [name, rawField] of Object.entries(properties)) {
    const view = toFieldView({
      name,
      rawField,
      depth,
      prefix,
      isRequired: required.includes(name),
    });

    into.push(view);

    const field = resolveSchema(rawField).schema;
    const nested = field && depth + 1 < MAX_FIELD_DEPTH ? expandableObject(field) : null;
    if (!nested || !field) {
      continue;
    }

    const separator = field.type === "array" ? `${ARRAY_ITEM_KEY_SUFFIX}.` : ".";
    collectFields({ schema: nested, depth: depth + 1, prefix: `${view.key}${separator}`, into });
  }
}

/** The number a numeric leaf shows in an example: the first stated bound, kept inside its own schema. */
function numericExample(schema: Record<string, unknown>): number {
  const isInteger = schema.type === "integer";

  for (const { key, round, step } of NUMERIC_EXAMPLE_BOUNDS) {
    const bound = schema[key];

    if (typeof bound === "number") {
      return isInteger ? round(bound) + step : bound + step;
    }
  }

  return 0;
}

function scalarExample({
  schema,
  nullable,
}: {
  schema: Record<string, unknown>;
  nullable: boolean;
}): unknown {
  if (schema.type === "number" || schema.type === "integer") {
    return numericExample(schema);
  }
  if (schema.type === "boolean") {
    return true;
  }

  if (schema.type === "string") {
    const format = typeof schema.format === "string" ? schema.format : null;

    return (format && EXAMPLE_BY_FORMAT[format]) ?? "string";
  }

  return nullable ? null : "string";
}

function objectExample({
  schema,
  depth,
}: {
  schema: Record<string, unknown>;
  depth: number;
}): Record<string, unknown> {
  const properties = asSchemaObject(schema.properties);
  if (properties) {
    return Object.fromEntries(
      Object.entries(properties).map(([name, field]) => [
        name,
        buildExample({ input: field, depth: depth + 1 }),
      ]),
    );
  }

  const additionalProperties = asSchemaObject(schema.additionalProperties);
  if (additionalProperties) {
    return {
      [ADDITIONAL_PROPERTY_EXAMPLE_KEY]: buildExample({
        input: additionalProperties,
        depth: depth + 1,
      }),
    };
  }

  // `additionalProperties: true` is labelled `object<string, unknown>`, so the example must show
  // an entry too, or the label and the example would disagree.
  return schema.additionalProperties === true ? { [ADDITIONAL_PROPERTY_EXAMPLE_KEY]: "string" } : {};
}

function buildExample({ input, depth }: { input: unknown; depth: number }): unknown {
  const { schema, nullable } = resolveSchema(input);

  if (!schema || depth > MAX_EXAMPLE_DEPTH) {
    return null;
  }
  if (schema.const !== undefined) {
    return schema.const;
  }
  if (schema.default !== undefined) {
    return schema.default;
  }
  if (schema.example !== undefined) {
    return schema.example;
  }

  const enumValues = Array.isArray(schema.enum) ? schema.enum : [];
  if (enumValues.length > 0) {
    return enumValues[0];
  }

  if (schema.type === "array") {
    return [buildExample({ input: schema.items, depth: depth + 1 })];
  }

  if (schema.type === "object") {
    return objectExample({ schema, depth });
  }

  return scalarExample({ schema, nullable });
}

/** @aiPurpose Project a payload schema into bounded fields and an example. @aiUsage Use from the API reference composer for request and response media. */
export function buildSchemaView({
  input,
  contentType,
}: {
  input: unknown;
  contentType: string;
}): SchemaView | null {
  const { schema } = resolveSchema(input);
  if (!schema) {
    return null;
  }

  const fields: SchemaFieldView[] = [];
  const expandable = expandableObject(schema);

  if (expandable) {
    collectFields({ schema: expandable, depth: 0, prefix: "", into: fields });
  }

  return {
    typeLabel: typeLabelFor(schema),
    contentType,
    fields,
    example: buildExample({ input: schema, depth: 0 }),
  };
}

