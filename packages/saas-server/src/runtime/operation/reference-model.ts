/** @aiPurpose Compose the API reference page and operation views from the generated OpenAPI document. */
import type { OpenAPIV3_1 } from "openapi-types";

import {
  isReference,
  operationAnchorId,
  scopeOfOperation,
  walkOperations,
  type HttpMethod,
  HTTP_METHODS,
  JSON_CONTENT_TYPE,
} from "@xsaas/saas-server/runtime/operation/openapi-walk.ts";
import { describeApiScope, isApiScope } from "@xsaas/saas-server/runtime/operation/scopes.ts";
import {
  buildSchemaView,
  constraintsFor,
  resolveSchema,
  typeLabelFor,
  type SchemaView,
} from "./reference-schema";

export type { SchemaFieldView } from "./reference-schema";

// Pure view model behind `/docs/api`: turns the generated OpenAPI 3.1 document into rows a server
// component can render without a spec-viewer library. Deliberately free of `server-only`, of React,
// and of any runtime import, so the whole mapping is unit-testable. MCP tool names are passed in
// rather than derived here: the docs view model must not depend on the MCP package's policy.

/** operationId -> the name the operation is advertised under to agents. */
type McpToolNames = ReadonlyMap<string, string>;

const EMPTY_TOOL_NAMES: McpToolNames = new Map();

export interface ParameterView {
  name: string;
  location: string;
  required: boolean;
  typeLabel: string;
  description: string | null;
  constraints: string[];
}

export interface ResponseView {
  status: string;
  description: string;
  schema: SchemaView | null;
}

export interface OperationView {
  /** Fragment this operation is addressable by, e.g. `operation-listTeams`. */
  anchorId: string;
  operationId: string;
  method: string;
  /** Full path template including the API base path. */
  path: string;
  /** First declared tag; the group this operation is rendered under. */
  tag: string;
  summary: string;
  description: string;
  scope: string | null;
  scopeDescription: string | null;
  /** Tool name when the operation is also exposed over MCP, else null. */
  mcpToolName: string | null;
  parameters: ParameterView[];
  requestBody: SchemaView | null;
  successResponses: ResponseView[];
  errorResponses: ResponseView[];
  curl: string;
  /** Lowercased haystack the client-side filter matches its tokens against. */
  searchText: string;
}

interface OperationGroupView {
  name: string;
  operations: OperationView[];
}

export interface ApiReferenceView {
  title: string;
  description: string;
  version: string;
  /** `servers[0].url`: the origin every operation path is resolved against. */
  baseUrl: string;
  groups: OperationGroupView[];
  operationCount: number;
  /** Methods the document actually uses, so the filter offers no dead chip. */
  methods: string[];
}

// The "else first key" arm is what keeps `application/problem+json` responses: the JSON media type
// alone would drop every error schema.
function preferredMediaType(content: Record<string, unknown> | undefined): string | null {
  if (!content) {
    return null;
  }
  if (content[JSON_CONTENT_TYPE]) {
    return JSON_CONTENT_TYPE;
  }

  return Object.keys(content)[0] ?? null;
}

function requestBodyView(operation: OpenAPIV3_1.OperationObject): SchemaView | null {
  const body = operation.requestBody;
  if (!body || isReference(body)) {
    return null;
  }

  const contentType = preferredMediaType(body.content);

  return contentType
    ? buildSchemaView({ input: body.content?.[contentType]?.schema, contentType })
    : null;
}

function responseViews(operation: OpenAPIV3_1.OperationObject): ResponseView[] {
  return Object.entries(operation.responses ?? {}).flatMap(([status, response]) => {
    if (!response || isReference(response)) {
      return [];
    }

    const content = response.content;
    const mediaType = preferredMediaType(content);

    return [
      {
        status,
        description: response.description ?? "",
        schema: mediaType
          ? buildSchemaView({ input: content?.[mediaType]?.schema, contentType: mediaType })
          : null,
      },
    ];
  });
}

export function buildCurlSnippet({
  method,
  url,
  bodyExample,
  contentType,
}: {
  method: string;
  url: string;
  bodyExample: unknown;
  contentType: string;
}): string {
  const lines = [
    method === "GET" ? `curl "${url}"` : `curl -X ${method} "${url}"`,
    `  -H "Authorization: Bearer $API_KEY"`,
  ];

  if (bodyExample !== undefined && bodyExample !== null) {
    lines.push(`  -H "Content-Type: ${contentType}"`);
    lines.push(`  -d '${JSON.stringify(bodyExample, null, 2)}'`);
  }

  return lines.join(" \\\n");
}

function buildSearchText({
  operation,
  method,
  path,
  parameters,
  requestBody,
}: {
  operation: OpenAPIV3_1.OperationObject;
  method: string;
  path: string;
  parameters: ParameterView[];
  requestBody: SchemaView | null;
}): string {
  return [
    method,
    path,
    operation.operationId ?? "",
    operation.summary ?? "",
    operation.description ?? "",
    ...(operation.tags ?? []),
    scopeOfOperation(operation) ?? "",
    ...parameters.map((parameter) => parameter.name),
    ...(requestBody?.fields.map((field) => field.key) ?? []),
  ]
    .join(" ")
    .toLowerCase();
}

function toOperationView({
  path,
  method,
  operation,
  serverUrl,
  mcpToolNames,
}: {
  path: string;
  method: HttpMethod;
  operation: OpenAPIV3_1.OperationObject;
  serverUrl: string;
  mcpToolNames: McpToolNames;
}): OperationView | null {
  const operationId = operation.operationId;
  if (!operationId) {
    return null;
  }

  const parameters: ParameterView[] = (operation.parameters ?? []).flatMap((parameter) => {
    if (isReference(parameter)) {
      return [];
    }

    const { schema, nullable } = resolveSchema(parameter.schema);

    return [
      {
        name: parameter.name,
        location: parameter.in,
        required: parameter.required === true || parameter.in === "path",
        typeLabel: nullable ? `${typeLabelFor(parameter.schema)} | null` : typeLabelFor(parameter.schema),
        description: parameter.description ?? null,
        constraints: schema ? constraintsFor(schema) : [],
      },
    ];
  });

  const requestBody = requestBodyView(operation);
  const responses = responseViews(operation);
  const successResponses = responses.filter((response) => response.status.startsWith("2"));
  const errorResponses = responses.filter((response) => !response.status.startsWith("2"));
  const scope = scopeOfOperation(operation);
  const upperMethod = method.toUpperCase();

  return {
    anchorId: operationAnchorId(operationId),
    operationId,
    method: upperMethod,
    path,
    tag: operation.tags?.[0] ?? "",
    summary: operation.summary ?? operationId,
    description: operation.description ?? "",
    scope,
    scopeDescription: scope && isApiScope(scope) ? describeApiScope(scope) : null,
    mcpToolName: mcpToolNames.get(operationId) ?? null,
    parameters,
    requestBody,
    successResponses,
    errorResponses,
    curl: buildCurlSnippet({
      method: upperMethod,
      url: `${serverUrl}${path}`,
      bodyExample: requestBody?.example,
      contentType: requestBody?.contentType ?? JSON_CONTENT_TYPE,
    }),
    searchText: buildSearchText({ operation, method: upperMethod, path, parameters, requestBody }),
  };
}

/** Tag order follows `document.tags`; operations with an unlisted tag are appended in encounter order. */
function groupOperations({
  operations,
  tags,
}: {
  operations: OperationView[];
  tags: OpenAPIV3_1.TagObject[];
}): OperationGroupView[] {
  const grouped = new Map<string, OperationView[]>(tags.map((tag) => [tag.name, []]));

  for (const operation of operations) {
    const existing = grouped.get(operation.tag);

    if (existing) {
      existing.push(operation);
    } else {
      grouped.set(operation.tag, [operation]);
    }
  }

  return [...grouped.entries()]
    .filter(([, members]) => members.length > 0)
    .map(([name, members]) => ({ name, operations: members }));
}

export function buildApiReferenceView({
  document,
  mcpToolNames = EMPTY_TOOL_NAMES,
}: {
  document: OpenAPIV3_1.Document;
  /** operationId -> MCP tool name, supplied by the caller so the docs never import the MCP package. */
  mcpToolNames?: McpToolNames;
}): ApiReferenceView {
  const serverUrl = document.servers?.[0]?.url ?? "";

  const operations = [...walkOperations(document)].flatMap(({ path, method, operation }) => {
    const view = toOperationView({ path, method, operation, serverUrl, mcpToolNames });

    return view ? [view] : [];
  });

  return {
    title: document.info.title,
    description: document.info.description ?? "",
    version: document.info.version,
    baseUrl: serverUrl,
    groups: groupOperations({ operations, tags: document.tags ?? [] }),
    operationCount: operations.length,
    methods: HTTP_METHODS.map((method) => method.toUpperCase()).filter((method) =>
      operations.some((operation) => operation.method === method),
    ),
  };
}
