const HTTP_METHODS = new Set(["get", "put", "post", "delete", "patch", "options", "head", "trace"]);
const RESERVED_FLAGS = new Set(["help", "version", "profile", "endpoint", "team", "format", "timeout-seconds", "token-stdin", "credential-store", "config", "input", "input-file", "body", "body-file"]);

export function deriveOperations(document) {
  const operations = [];
  const ids = new Set();
  const commands = new Set();
  for (const [path, rawPathItem] of Object.entries(document.paths ?? {})) {
    const pathItem = dereference({ document, value: rawPathItem });
    for (const [method, operation] of Object.entries(pathItem)) {
      if (!HTTP_METHODS.has(method)) {
        continue;
      }
      operations.push(deriveOperation({ document, pathItem, operation, method, path, ids, commands }));
    }
  }
  for (const command of commands) {
    if ([...commands].some((other) => other !== command && other.startsWith(`${command} `))) {
      throw new Error(`CLI command is also a group: ${command}`);
    }
  }
  return operations.sort((left, right) => left.id.localeCompare(right.id, "en"));
}

function deriveOperation({ document, pathItem, operation, method, path, ids, commands }) {
  const id = registerOperationId({ operation, method, path, ids });
  const command = operationCommand(operation);
  const key = command.join(" ");
  if (commands.has(key)) {
    throw new Error(`Duplicate CLI command: ${key}`);
  }
  commands.add(key);
  const { fields, body } = operationFields({ document, pathItem, operation });
  return { id, command, method, path, summary: operation.summary ?? id, description: operation.description ?? "", fields, body, security: operation.security ?? document.security ?? [] };
}

function registerOperationId({ operation, method, path, ids }) {
  const id = operation.operationId;
  if (!id || !/^[a-zA-Z_$][\w$]*$/.test(id) || ids.has(id)) {
    throw new Error(`Missing, duplicate or unsupported operationId at ${method} ${path}: ${id}`);
  }
  ids.add(id);
  return id;
}

function operationCommand(operation) {
  const id = operation.operationId;
  const command = operation["x-cli"]?.command ?? [slug(operation.tags?.[0] ?? "operations"), id];
  if (!Array.isArray(command) || command.length === 0 || command.some((part) => typeof part !== "string" || !/^[\w-]+$/.test(part)) || ["auth", "profiles"].includes(command[0])) {
    throw new Error(`Invalid or reserved x-cli.command for ${id}`);
  }
  return command;
}

function operationFields({ document, pathItem, operation }) {
  const fields = parameterFields({ document, pathItem, operation });
  const body = operationBody({ document, operation });
  for (const [name, schema] of Object.entries(body?.schema.properties ?? {})) {
    fields.push({ name, location: "body", required: body.schema.required?.includes(name) ?? false, schema, description: schema.description ?? "" });
  }
  assignFieldFlags({ fields, operation });
  return { fields, body };
}

function parameterFields({ document, pathItem, operation }) {
  const mergedParameters = new Map();
  for (const raw of [...(pathItem.parameters ?? []), ...(operation.parameters ?? [])]) {
    const parameter = dereference({ document, value: raw });
    if (!["path", "query", "header", "cookie"].includes(parameter.in)) {
      throw new Error(`Unsupported parameter location for ${operation.operationId}`);
    }
    mergedParameters.set(`${parameter.in}:${parameter.name}`, parameter);
  }
  return [...mergedParameters.values()].map((parameter) => ({
    name: parameter.name, location: parameter.in, required: parameter.required === true,
    schema: resolveSchema({ document, schema: parameter.schema ?? {} }), description: parameter.description ?? "",
  }));
}

function operationBody({ document, operation }) {
  const requestBody = dereference({ document, value: operation.requestBody });
  if (requestBody) {
    const content = requestBody.content ?? {};
    const mediaType = Object.keys(content).find((type) => type === "application/json" || type.endsWith("+json"));
    if (!mediaType) {
      throw new Error(`CLI requires a supported JSON request body: ${operation.operationId}`);
    }
    return { required: requestBody.required === true, schema: resolveSchema({ document, schema: content[mediaType].schema ?? {} }) };
  }
}

function assignFieldFlags({ fields, operation }) {
  const candidates = fields.map((field) => slug(field.name));
  const flags = new Set();
  for (const [index, field] of fields.entries()) {
    const base = candidates[index];
    field.flag = RESERVED_FLAGS.has(base) || base.startsWith("no-") || candidates.filter((name) => name === base).length > 1 ? `${field.location}-${base}` : base;
    if (flags.has(field.flag)) {
      throw new Error(`CLI flag collision in ${operation.operationId}: ${field.flag}`);
    }
    flags.add(field.flag);
  }
}

export function assertSurfaceIsolation({ publicDocument, adminDocument }) {
  const publicText = JSON.stringify(publicDocument);
  const scopes = Object.values(adminDocument.components?.securitySchemes ?? {})
    .flatMap((scheme) => Object.values(scheme.flows ?? {}).flatMap((flow) => Object.keys(flow.scopes ?? {})));
  const publicIds = new Set(deriveOperations(publicDocument).map((operation) => operation.id));
  const privateOperations = deriveOperations(adminDocument);
  const needles = [...new Set(scopes.filter((scope) => scope.startsWith("admin:"))), ...privateOperations.map((operation) => operation.path), ...privateOperations.map((operation) => operation.id).filter((id) => !publicIds.has(id))];
  const leaked = needles.filter((needle) => publicText.includes(needle));
  if (leaked.length) {
    throw new Error(`Private declarations leaked into public document: ${leaked.join(", ")}`);
  }
}

export function oauthDefaults(document) {
  const flow = Object.values(document.components?.securitySchemes ?? {}).flatMap((scheme) => Object.values(scheme.flows ?? {})).find((entry) => entry.authorizationUrl && entry.tokenUrl);
  return flow ? { authorizationPath: new URL(flow.authorizationUrl, document.servers?.[0]?.url).pathname, tokenPath: new URL(flow.tokenUrl, document.servers?.[0]?.url).pathname } : {};
}

function dereference({ document, value }) {
  const visited = new Set();
  while (value?.$ref) {
    if (!value.$ref.startsWith("#/") || visited.has(value.$ref)) {
      throw new Error(`Unsupported or cyclic OpenAPI reference: ${value.$ref}`);
    }
    visited.add(value.$ref);
    value = value.$ref.slice(2).split("/").reduce((object, key) => object?.[key.replace(/~1/g, "/").replace(/~0/g, "~")], document);
    if (!value) {
      throw new Error("Unresolved OpenAPI reference.");
    }
  }
  return value;
}

function resolveSchema({ document, schema, seen = new Set() }) {
  if (!schema || typeof schema !== "object") {
    return schema;
  }
  if (schema.$ref) {
    if (seen.has(schema.$ref)) {
      return {};
    }
    const next = new Set([...seen, schema.$ref]);
    return resolveSchema({ document, schema: dereference({ document, value: schema }), seen: next });
  }
  const result = { ...schema };
  if (schema.properties) {
    result.properties = Object.fromEntries(Object.entries(schema.properties).map(([name, child]) => [name, resolveSchema({ document, schema: child, seen })]));
  }
  if (schema.items) {
    result.items = resolveSchema({ document, schema: schema.items, seen });
  }
  for (const keyword of ["allOf", "anyOf", "oneOf"]) {
    if (schema[keyword]) {
      result[keyword] = schema[keyword].map((child) => resolveSchema({ document, schema: child, seen }));
    }
  }
  if (result.allOf?.every((part) => part.type === "object" || part.properties)) {
    result.properties = Object.assign({}, ...result.allOf.map((part) => part.properties), result.properties);
    result.required = [...new Set([...result.allOf.flatMap((part) => part.required ?? []), ...(result.required ?? [])])];
  }
  return result;
}

function slug(value) {
  return value.replace(/([a-z0-9])([A-Z])/g, "$1-$2").replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "").toLowerCase();
}
