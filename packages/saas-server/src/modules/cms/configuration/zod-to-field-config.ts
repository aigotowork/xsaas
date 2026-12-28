/** @aiPurpose Derive editable CMS field descriptions from native Zod schemas without changing validation semantics. */
import { z } from "@xsaas/saas-server/contracts/validation.ts";

export interface FieldConfig {
  name: string;
  label: string;
  type: "string" | "number" | "date" | "textarea" | "boolean" | "select";
  required: boolean;
  placeholder?: string;
  description?: string;
  defaultValue?: unknown;
  options?: Array<{ label: string; value: string }>;
  validation?: {
    min?: number;
    max?: number;
    minLength?: number;
    maxLength?: number;
    pattern?: string;
  };
}

/** @aiPurpose Describe supported CMS fields. @aiUsage Pass a collection object schema; unsupported fields are warned about and omitted. */
export function zodSchemaToFieldConfigs(schema: z.ZodType): FieldConfig[] {
  if (!(schema instanceof z.ZodObject)) {
    return [];
  }
  return Object.entries(schema.shape).flatMap(([name, field]) => {
    const config = toFieldConfig({ name, schema: field as z.ZodType });
    return config ? [config] : [];
  });
}

function toFieldConfig({ name, schema }: { name: string; schema: z.ZodType }): FieldConfig | undefined {
  const { current, required, defaultValue } = unwrapFieldSchema(schema);
  const base = { name, label: fieldLabel(name), required, defaultValue };
  if (current instanceof z.ZodString) {
    const validation = getStringFieldValidation(current);
    return {
      ...base,
      type: current.maxLength !== null && current.maxLength > 100 ? "textarea" : "string",
      ...(Object.keys(validation).length ? { validation } : {}),
    };
  }
  if (current instanceof z.ZodNumber) {
    const validation = getNumberFieldValidation(current);
    return { ...base, type: "number", ...(Object.keys(validation).length ? { validation } : {}) };
  }
  if (current instanceof z.ZodDate) {
    return { ...base, type: "date" };
  }
  if (current instanceof z.ZodBoolean) {
    return { ...base, type: "boolean" };
  }
  if (current instanceof z.ZodEnum) {
    return { ...base, type: "select", options: current.options.map((value) => ({ label: fieldLabel(String(value)), value: String(value) })) };
  }
  console.warn(`Unsupported Zod type for field "${name}":`, current.type);
  return undefined;
}

function unwrapFieldSchema(schema: z.ZodType) {
  let current = schema;
  let required = true;
  let defaultValue: unknown;
  while (current instanceof z.ZodOptional || current instanceof z.ZodNullable ||
    current instanceof z.ZodDefault || current instanceof z.ZodPrefault) {
    required = false;
    if (current instanceof z.ZodDefault || current instanceof z.ZodPrefault) {
      defaultValue = current.def.defaultValue;
    }
    current = current.unwrap() as z.ZodType;
  }
  return { current, required, defaultValue };
}

function getStringFieldValidation(schema: z.ZodString): NonNullable<FieldConfig["validation"]> {
  const validation: NonNullable<FieldConfig["validation"]> = {};
  if (schema.minLength !== null) {
    validation.minLength = schema.minLength;
  }
  if (schema.maxLength !== null) {
    validation.maxLength = schema.maxLength;
  }
  for (const check of schema.def.checks ?? []) {
    const definition = check._zod.def;
    if (definition.check === "string_format" && "pattern" in definition && definition.pattern instanceof RegExp) {
      validation.pattern = definition.pattern.source;
    }
  }
  return validation;
}

function getNumberFieldValidation(schema: z.ZodNumber): NonNullable<FieldConfig["validation"]> {
  const validation: NonNullable<FieldConfig["validation"]> = {};
  if (schema.minValue !== null) {
    validation.min = schema.minValue;
  }
  if (schema.maxValue !== null) {
    validation.max = schema.maxValue;
  }
  return validation;
}

function fieldLabel(name: string): string {
  return name.replace(/([A-Z])/g, " $1").replace(/[-_]/g, " ").replace(/^./, (value) => value.toUpperCase()).trim();
}
