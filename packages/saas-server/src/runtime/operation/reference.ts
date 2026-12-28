import "server-only";

import { apiDocument } from "@xsaas/saas-server/runtime/http/openapi/document.ts";
import { mcpToolNameByOperationId } from "@xsaas/saas-server/runtime/mcp/derive-tools.ts";
import { lazyValue } from "@xsaas/saas-server/runtime/utils/lazy-value.ts";
import { buildApiReferenceView } from "./reference-model";

// OpenAPI and MCP names change with the build, never with request identity or locale.
export const getApiReferenceView = lazyValue(async () => {
  const document = apiDocument();
  return buildApiReferenceView({ document, mcpToolNames: mcpToolNameByOperationId(document) });
});

export const getApiReferenceIndex = lazyValue(async () => {
  const view = await getApiReferenceView();
  return {
    version: view.version,
    baseUrl: view.baseUrl,
    methods: view.methods,
    operationCount: view.operationCount,
    groups: view.groups.map((group) => ({
      name: group.name,
      // Select before passing to RSC components: development Flight also records server props.
      operations: group.operations.map(({ anchorId, operationId, method, path, summary, searchText }) => ({
        anchorId, operationId, method, path, summary, searchText,
      })),
    })),
  };
});
