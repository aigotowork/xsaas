import { readFile } from "node:fs/promises";
import { readStdin } from "./oauth.mjs";
import { usageError } from "./errors.mjs";

const INPUT_LOCATIONS = new Set(["path", "query", "body", "headers", "cookie"]);

export async function operationInput({ operation, options, context }) {
  const input = await readOperationInput({ options, context });
  for (const field of operation.fields) {
    const value = options[field.flag.replace(/-([a-z])/g, (_match, letter) => letter.toUpperCase())];
    const location = field.location === "header" ? "headers" : field.location;
    if (value !== undefined) {
      mergeFieldOption({ input, field, location, value });
    }
    applyTeamDefault({ input, field, context });
    validateRequiredField({ input, field, location, operation });
  }
  if (operation.body?.required && input.body === undefined) {
    throw usageError("This operation requires a JSON body; use --body, --body-file, or generated field options.");
  }
  if (!operation.body && input.body !== undefined) {
    throw usageError("This operation does not accept a body.");
  }
  validateLocations({ input, operation });
  return input;
}

async function readOperationInput({ options, context }) {
  validateInputSources({ options, context });
  const input = await readInputEnvelope(options);
  if (options.body !== undefined || options.bodyFile !== undefined) {
    if (Object.hasOwn(input, "body")) {
      throw usageError("Body was supplied both in the input envelope and a body option.");
    }
    input.body = options.body !== undefined ? parseJson(options.body) : parseJson(await readInputFile(options.bodyFile));
  }
  return input;
}

function mergeFieldOption({ input, field, location, value }) {
  if (!input[location]) {
    input[location] = {};
  }
  if (typeof input[location] !== "object" || Array.isArray(input[location])) {
    throw usageError(`Cannot combine --${field.flag} with a non-object ${location} input.`);
  }
  if (Object.hasOwn(input[location], field.name)) {
    throw usageError(`${field.name} was supplied both in JSON and --${field.flag}.`);
  }
  Object.defineProperty(input[location], field.name, { value: decodeValue({ value, schema: field.schema, label: `--${field.flag}` }), enumerable: true, configurable: true, writable: true });
}

function applyTeamDefault({ input, field, context }) {
  if (field.location === "path" && field.name === "teamId" && input.path?.teamId === undefined && context.team !== undefined) {
    input.path = { ...input.path, teamId: context.team };
  }
}

function validateRequiredField({ input, field, location, operation }) {
  if (field.required && input[location]?.[field.name] === undefined && !(location === "body" && !operation.body?.required && input.body === undefined)) {
    throw usageError(`Missing ${field.name}; use --${field.flag} or --input-file.`);
  }
}

function validateInputSources({ options, context }) {
  const sources = [options.input, options.inputFile].filter((value) => value !== undefined);
  if (sources.length > 1 || (options.body !== undefined && options.bodyFile !== undefined)) {
    throw usageError("Choose one of --input/--input-file and one of --body/--body-file.");
  }
  const stdinConsumers = Number(options.inputFile === "-") + Number(options.bodyFile === "-") + Number(Boolean(context.options.tokenStdin));
  if (stdinConsumers > 1) {
    throw usageError("Credential and request inputs cannot share stdin.");
  }
}

async function readInputEnvelope(options) {
  const input = options.input !== undefined ? parseJson(options.input) : options.inputFile !== undefined ? parseJson(await readInputFile(options.inputFile)) : {};
  if (!input || Array.isArray(input) || typeof input !== "object") {
    throw usageError("--input must be an object containing path/query/body/headers/cookie.");
  }
  for (const name of Object.keys(input)) {
    if (!INPUT_LOCATIONS.has(name)) {
      throw usageError(`Unknown input envelope key: ${name}`);
    }
  }
  return input;
}

function validateLocations({ input, operation }) {
  for (const location of ["path", "query", "headers", "cookie"]) {
    if (input[location] !== undefined && (!input[location] || typeof input[location] !== "object" || Array.isArray(input[location]))) {
      throw usageError(`${location} must be a JSON object.`);
    }
    const fields = operation.fields.filter((field) => (field.location === "header" ? "headers" : field.location) === location);
    for (const name of Object.keys(input[location] ?? {})) {
      if (!fields.some((field) => field.name === name)) {
        throw usageError(`Unknown ${location} field: ${name}`);
      }
    }
  }
  if (input.headers && Object.keys(input.headers).some((name) => ["authorization", "host", "cookie"].includes(name.toLowerCase()))) {
    throw usageError("Credential headers cannot be supplied in operation input.");
  }
  if (input.cookie) {
    const cookies = Object.entries(input.cookie).map(([name, value]) => `${encodeURIComponent(name)}=${encodeURIComponent(String(value))}`).join("; ");
    input.headers = { ...input.headers, Cookie: cookies };
    delete input.cookie;
  }
}

export function decodeValue({ value, schema, label }) {
  const alternatives = schema.anyOf ?? schema.oneOf;
  if (alternatives) {
    return decodeUnion({ value, alternatives, label });
  }
  const decoded = decodeTypedValue({ value, schema, label });
  if (schema.enum && !schema.enum.includes(decoded)) {
    throw usageError(`${label} must be one of: ${schema.enum.map((item) => JSON.stringify(item)).join(", ")}.`);
  }
  return decoded;
}

function decodeUnion({ value, alternatives, label }) {
  if (value === "null" && alternatives.some((alternative) => alternative.type === "null")) {
    return null;
  }
  for (const alternative of alternatives) {
    try {
      return decodeValue({ value, schema: alternative, label });
    } catch {
      // Try the next contract variant before rejecting the flag.
    }
  }
  throw usageError(`${label} does not match any allowed input type.`);
}

function decodeTypedValue({ value, schema, label }) {
  const types = Array.isArray(schema.type) ? schema.type : [schema.type];
  if (value === "null" && types.includes("null")) {
    return null;
  }
  if (types.includes("boolean")) {
    if (!["true", "false"].includes(value)) {
      throw usageError(`${label} must be true or false.`);
    }
    return value === "true";
  }
  if (types.includes("integer") || types.includes("number")) {
    return decodeNumber({ value, schema, label, integer: types.includes("integer") });
  }
  if (types.includes("array") || types.includes("object") || !schema.type) {
    return decodeJsonValue({ value, schema, label, types });
  }
  if (types.includes("null")) {
    throw usageError(`${label} must be null.`);
  }
  if ((schema.maxLength !== undefined && value.length > schema.maxLength) || (schema.minLength !== undefined && value.length < schema.minLength)) {
    throw usageError(`${label} has an invalid length.`);
  }
  return value;
}

function decodeJsonValue({ value, schema, label, types }) {
  const decoded = parseJson(value);
  if ((types.includes("array") && !Array.isArray(decoded)) || (types.includes("object") && (!decoded || Array.isArray(decoded) || typeof decoded !== "object"))) {
    throw usageError(`${label} requires a JSON ${schema.type}.`);
  }
  return decoded;
}

function decodeNumber({ value, schema, label, integer }) {
  const decoded = Number(value);
  if (value.trim() === "" || !Number.isFinite(decoded) || (integer && !Number.isInteger(decoded))) {
    throw usageError(`${label} must be a finite ${integer ? "integer" : "number"}.`);
  }
  if ((schema.minimum !== undefined && decoded < schema.minimum) || (schema.maximum !== undefined && decoded > schema.maximum)) {
    throw usageError(`${label} is outside the allowed range.`);
  }
  return decoded;
}

async function readInputFile(filename) {
  try {
    return filename === "-" ? await readStdin() : await readFile(filename, "utf8");
  } catch (error) {
    throw usageError(`Cannot read input: ${error.message}`);
  }
}

function parseJson(value) {
  try {
    return JSON.parse(value);
  } catch {
    throw usageError("Invalid JSON input. Use a JSON file for complex values.");
  }
}
