import test from "node:test";
import { join } from "node:path";
import { resolveApplicationContext } from "../tooling/src/application/context.mjs";

const application = resolveApplicationContext();
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { deriveOperations, assertSurfaceIsolation } from "@xsaas/tooling/codegen/api-clients/openapi.mjs";
import { decodeValue, operationInput } from "../cli-runtime/inputs.mjs";

const publicDocument = JSON.parse(await readFile(new URL(import.meta.resolve("@xsaas/app/clients/sdk/openapi.json"))));
const adminDocument = JSON.parse(await readFile(new URL(import.meta.resolve("@xsaas/app/clients/admin-sdk/openapi.json"))));

void test("all operations generate from one document; public/admin surfaces stay separate", async () => {
  assertSurfaceIsolation({ publicDocument, adminDocument });
  for (const [document, packageName] of [[publicDocument, "cli"], [adminDocument, "admin-cli"]]) {
    const operations = deriveOperations(document);
    const source = await readFile(join(application.clientsRoot, packageName, "src/operations.ts"), "utf8");
    assert.ok(operations.length > 0);
    for (const operation of operations) {
      assert.ok(source.includes(`invoke: sdk.${operation.id}`));
      assert.ok(source.includes(`...${JSON.stringify(operation)}, invoke: sdk.${operation.id}`), `metadata drift for ${operation.id}`);
    }
    assert.equal((source.match(/invoke: sdk\./g) ?? []).length, operations.length);
  }
  const publicSources = await Promise.all(["sdk/src/generated/sdk.gen.ts", "sdk/src/generated/types.gen.ts", "cli/src/operations.ts", "cli/COMMANDS.md"].map((filename) => readFile(join(application.clientsRoot, filename), "utf8")));
  for (const operation of deriveOperations(adminDocument)) {
    for (const source of publicSources) {
      assert.ok(!source.includes(operation.id), `public artifacts expose ${operation.id}`);
      assert.ok(!source.includes(operation.path));
    }
  }
  assert.equal(JSON.parse(await readFile(new URL(import.meta.resolve("@xsaas/app/clients/admin-sdk/package.json")))).private, true);
  assert.equal(JSON.parse(await readFile(new URL(import.meta.resolve("@xsaas/app/clients/admin-cli/package.json")))).private, true);
});

void test("refs, path-item parameters, body flags and explicit CLI command metadata", () => {
  const document = { openapi: "3.1.0", components: { schemas: { Input: { type: "object", properties: { count: { type: "integer" }, options: { type: "array", items: { type: "string" } } }, required: ["count"] } }, parameters: { ID: { name: "id", in: "path", required: true, schema: { type: "string" } } } }, paths: { "/items/{id}": { parameters: [{ $ref: "#/components/parameters/ID" }], patch: { operationId: "updateItem", tags: ["Items"], "x-cli": { command: ["items", "update"] }, requestBody: { required: true, content: { "application/json": { schema: { $ref: "#/components/schemas/Input" } } } } } } } };
  const [operation] = deriveOperations(document);
  assert.deepEqual(operation.command, ["items", "update"]);
  assert.equal(operation.fields.find((field) => field.name === "id").required, true);
  assert.equal(operation.fields.find((field) => field.name === "count").schema.type, "integer");
  assert.throws(() => deriveOperations({ ...document, paths: { "/other": { get: { operationId: "same", tags: ["Items"] } }, "/else": { get: { operationId: "same", tags: ["Items"] } } } }), /duplicate/);
  assert.throws(() => deriveOperations({ ...document, paths: { "/file": { post: { operationId: "upload", requestBody: { content: { "multipart/form-data": { schema: {} } } } } } } }), /supported JSON/);
});

void test("flags decode booleans, numeric bounds, arrays, nullable and enum inputs", () => {
  const decode = (value, schema) => decodeValue({ value, schema, label: "--value" });
  assert.equal(decode("false", { type: "boolean" }), false);
  assert.equal(decode("10", { type: "integer", minimum: 1 }), 10);
  assert.deepEqual(decode('["a","b"]', { type: "array" }), ["a", "b"]);
  assert.equal(decode("null", { anyOf: [{ type: "string" }, { type: "null" }] }), null);
  assert.throws(() => decode("no", { type: "boolean" }));
  assert.throws(() => decode("2.5", { type: "integer" }));
  assert.throws(() => decode("11", { type: "integer", maximum: 10 }));
  assert.throws(() => decode("unknown", { type: "string", enum: ["valid"] }));
});

void test("union flags preserve ordered fallback, nullable preference and variant errors", () => {
  const cases = [
    { value: "null", schema: { oneOf: [{ type: "string" }, { type: "null" }] }, expected: null },
    { value: "2", schema: { oneOf: [{ type: "string" }, { type: "integer" }] }, expected: "2" },
    { value: "2", schema: { anyOf: [{ type: "integer" }, { type: "string" }] }, expected: 2 },
    { value: "2.5", schema: { anyOf: [{ type: "integer" }, { type: "number" }] }, expected: 2.5 },
    { value: "4", schema: { oneOf: [{ type: "integer", maximum: 3 }, { type: "string", enum: ["4"] }] }, expected: "4" },
    { value: "false", schema: { anyOf: [{ type: "boolean", enum: [true] }, { type: "string" }] }, expected: "false" },
    { value: "true", schema: { anyOf: [{ oneOf: [{ type: "integer" }, { type: "boolean" }] }] }, expected: true },
    { value: "true", schema: { anyOf: [{ type: "string" }], oneOf: [{ type: "boolean" }], enum: [false] }, expected: "true" },
    { value: "{}", schema: { anyOf: [{ type: "array" }, { type: "object" }] }, expected: {} },
  ];
  for (const { value, schema, expected } of cases) {
    assert.deepEqual(decodeValue({ value, schema, label: "--value" }), expected);
  }
  assert.throws(() => decodeValue({ value: "no", schema: { anyOf: [{ type: "boolean" }, { type: "integer" }] }, label: "--value" }), {
    message: "--value does not match any allowed input type.", code: "CLI_INPUT_ERROR", exitCode: 2,
  });
});

void test("typed flags preserve coercion, inclusive bounds and JSON shape decoding", () => {
  const cases = [
    { value: "true", schema: { type: "boolean", enum: [true] }, expected: true },
    { value: "0", schema: { type: "integer", minimum: 0, maximum: 0 }, expected: 0 },
    { value: "0x10", schema: { type: "integer" }, expected: 16 },
    { value: " 2.5 ", schema: { type: "number", minimum: 2.5, maximum: 2.5 }, expected: 2.5 },
    { value: "2", schema: { type: "integer", enum: [2] }, expected: 2 },
    { value: "null", schema: { type: ["number", "null"], enum: [null] }, expected: null },
    { value: "2", schema: { type: ["number", "null"] }, expected: 2 },
    { value: "[]", schema: { type: ["array", "null"] }, expected: [] },
    { value: "{}", schema: { type: "object" }, expected: {} },
    { value: "false", schema: {}, expected: false },
    { value: "null", schema: {}, expected: null },
    { value: "abc", schema: { type: "string", minLength: 3, maxLength: 3 }, expected: "abc" },
    { value: "", schema: { type: "string", maxLength: 0 }, expected: "" },
  ];
  for (const { value, schema, expected } of cases) {
    assert.deepEqual(decodeValue({ value, schema, label: "--value" }), expected);
  }
});

void test("invalid flags retain their public messages and usage-error category", () => {
  const cases = [
    { value: "TRUE", schema: { type: "boolean" }, message: "--value must be true or false." },
    { value: " ", schema: { type: "integer" }, message: "--value must be a finite integer." },
    { value: "Infinity", schema: { type: "number" }, message: "--value must be a finite number." },
    { value: "NaN", schema: { type: "number" }, message: "--value must be a finite number." },
    { value: "2.5", schema: { type: "integer" }, message: "--value must be a finite integer." },
    { value: "0", schema: { type: "number", minimum: 1 }, message: "--value is outside the allowed range." },
    { value: "2", schema: { type: "number", maximum: 1 }, message: "--value is outside the allowed range." },
    { value: "{}", schema: { type: "array" }, message: "--value requires a JSON array." },
    { value: "[]", schema: { type: "object" }, message: "--value requires a JSON object." },
    { value: "null", schema: { type: "object" }, message: "--value requires a JSON object." },
    { value: "false", schema: { type: "object" }, message: "--value requires a JSON object." },
    { value: "{", schema: { type: "object" }, message: "Invalid JSON input. Use a JSON file for complex values." },
    { value: "text", schema: {}, message: "Invalid JSON input. Use a JSON file for complex values." },
    { value: "false", schema: { type: "null" }, message: "--value must be null." },
    { value: "text", schema: { type: ["string", "null"] }, message: "--value must be null." },
    { value: "ab", schema: { type: "string", minLength: 3 }, message: "--value has an invalid length." },
    { value: "abcd", schema: { type: "string", maxLength: 3 }, message: "--value has an invalid length." },
    { value: "2", schema: { type: "integer", enum: [1] }, message: "--value must be one of: 1." },
    { value: "null", schema: { type: ["number", "null"], enum: [1] }, message: "--value must be one of: 1." },
  ];
  for (const { value, schema, message } of cases) {
    assert.throws(() => decodeValue({ value, schema, label: "--value" }), { message, code: "CLI_INPUT_ERROR", exitCode: 2 });
  }
});

void test("operation input combines decoded flags, team defaults, headers and cookies", async () => {
  const operation = { body: { required: true }, fields: [
    { name: "teamId", location: "path", flag: "team-id", required: true, schema: { type: "string" } },
    { name: "count", location: "query", flag: "count", schema: { type: "integer", maximum: 2 } },
    { name: "enabled", location: "body", flag: "enabled", required: true, schema: { anyOf: [{ type: "boolean" }, { type: "null" }] } },
    { name: "X-Request", location: "header", flag: "x-request", schema: { type: "string" } },
    { name: "session", location: "cookie", flag: "session", schema: { type: "string" } },
  ] };
  const input = await operationInput({ operation, options: { count: "2", enabled: "null", xRequest: "trace", session: "a b" }, context: { team: "team-1", options: {} } });
  assert.deepEqual(input, { path: { teamId: "team-1" }, query: { count: 2 }, body: { enabled: null }, headers: { "X-Request": "trace", Cookie: "session=a%20b" } });
});

void test("operation input rejects source conflicts before reading files or stdin", async () => {
  const cases = [
    { options: { input: "{}", inputFile: "-" }, message: "Choose one of --input/--input-file and one of --body/--body-file." },
    { options: { body: "{}", bodyFile: "-" }, message: "Choose one of --input/--input-file and one of --body/--body-file." },
    { options: { inputFile: "-", bodyFile: "-" }, message: "Credential and request inputs cannot share stdin." },
    { options: { inputFile: "-" }, tokenStdin: true, message: "Credential and request inputs cannot share stdin." },
    { options: { bodyFile: "-" }, tokenStdin: true, message: "Credential and request inputs cannot share stdin." },
    { options: { input: '{"body":null}', body: "{}" }, message: "Body was supplied both in the input envelope and a body option." },
  ];
  for (const { options, tokenStdin, message } of cases) {
    await assert.rejects(operationInput({ operation: { fields: [] }, options, context: { options: { tokenStdin } } }), { message, code: "CLI_INPUT_ERROR", exitCode: 2 });
  }
});

void test("operation input retains duplicate-field and protected-header rejection", async () => {
  const field = { name: "count", location: "query", flag: "count", schema: { type: "integer" } };
  await assert.rejects(operationInput({ operation: { fields: [field] }, options: { input: '{"query":{"count":1}}', count: "2" }, context: { options: {} } }), {
    message: "count was supplied both in JSON and --count.", code: "CLI_INPUT_ERROR", exitCode: 2,
  });
  for (const name of ["Authorization", "HOST", "Cookie"]) {
    const operation = { fields: [{ name, location: "header", flag: "header", schema: { type: "string" } }] };
    await assert.rejects(operationInput({ operation, options: { header: "value" }, context: { options: {} } }), {
      message: "Credential headers cannot be supplied in operation input.", code: "CLI_INPUT_ERROR", exitCode: 2,
    });
  }
});

void test("operation metadata keeps parameter overrides, flag disambiguation and security inheritance", () => {
  const security = [{ bearerAuth: ["items:read"] }];
  const document = { security, paths: { "/items/{teamId}": {
    parameters: [{ in: "query", name: "name", schema: { type: "string" } }, { in: "path", name: "teamId", required: true, schema: { type: "string" } }],
    post: { operationId: "updateItem", parameters: [{ in: "query", name: "name", schema: { type: "integer" } }], requestBody: { content: { "application/problem+json": { schema: { type: "object", required: ["name"], properties: { name: { type: "string" }, format: { type: "string" }, noCache: { type: "boolean" } } } } } } },
    get: { operationId: "readItem", security: [] },
  } } };
  const [read, update] = deriveOperations(document);
  assert.deepEqual(read.security, []);
  assert.deepEqual(update.security, security);
  assert.deepEqual(update.fields.map((field) => [field.flag, field.schema.type, field.required]), [
    ["query-name", "integer", false], ["team-id", "string", true], ["body-name", "string", true], ["body-format", "string", false], ["body-no-cache", "boolean", false],
  ]);
  assert.equal(update.body.required, false);
});

void test("operation commands retain reserved, duplicate and group-prefix rejections", () => {
  const cases = [
    { commands: [["auth", "read"]], message: "Invalid or reserved x-cli.command for operation0" },
    { commands: [["items", "read"], ["items", "read"]], message: "Duplicate CLI command: items read" },
    { commands: [["items"], ["items", "read"]], message: "CLI command is also a group: items" },
  ];
  for (const { commands, message } of cases) {
    const paths = Object.fromEntries(commands.map((command, index) => [`/items/${index}`, { get: { operationId: `operation${index}`, "x-cli": { command } } }]));
    assert.throws(() => deriveOperations({ paths }), { message });
  }
  assert.throws(() => deriveOperations({ paths: { "/items": { get: { operationId: "read", parameters: [{ in: "invalid", name: "name" }] } } } }), { message: "Unsupported parameter location for read" });
  assert.throws(() => deriveOperations({ paths: { "/items": { get: { operationId: "read", parameters: [{ in: "query", name: "fooBar" }, { in: "query", name: "foo-bar" }] } } } }), { message: "CLI flag collision in read: query-foo-bar" });
});

void test("optional bodies and team fallback preserve field-level required and conflict order", async () => {
  const context = { team: "default-team", options: {} };
  const operation = { body: { required: false }, fields: [
    { name: "teamId", location: "path", flag: "team-id", required: true, schema: { type: "string" } },
    { name: "name", location: "body", flag: "name", required: true, schema: { type: "string" } },
  ] };
  assert.deepEqual(await operationInput({ operation, options: {}, context }), { path: { teamId: context.team } });
  assert.deepEqual(await operationInput({ operation, options: { teamId: "explicit", name: "value" }, context }), { path: { teamId: "explicit" }, body: { name: "value" } });
  await assert.rejects(operationInput({ operation, options: { body: "{}" }, context }), { message: "Missing name; use --name or --input-file." });
  await assert.rejects(operationInput({ operation, options: { input: '{"path":{"teamId":"json"}}', teamId: "flag" }, context }), { message: "teamId was supplied both in JSON and --team-id." });
  await assert.rejects(operationInput({ operation, options: { input: '{"unknown":true}', bodyFile: "/missing-body.json" }, context }), { message: "Unknown input envelope key: unknown" });
  await assert.rejects(operationInput({ operation, options: { input: '{"body":null}', bodyFile: "/missing-body.json" }, context }), { message: "Body was supplied both in the input envelope and a body option." });
});
