import type { OpenAPIV3_1 } from "openapi-types";
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test, vi } from "vitest";

import fixtureJson from "../../../../../../../../tests/fixtures/api-openapi-document";
import { buildApiReferenceView } from "@xsaas/saas-server/runtime/operation/reference-model.ts";
import { apiOperationPathname } from "@xsaas/saas-server/runtime/operation/reference-paths.ts";
import { convertHtmlToMarkdown } from "@xsaas/saas-server/modules/content/representations/convert-html.ts";
import { ApiReferenceIndex } from "./api-reference-index";

vi.mock("@xsaas/saas-vinext/i18n/navigation.ts", () => ({
  Link: ({ href, children }: { href: string; children: ReactNode }) => createElement("a", { href }, children),
}));

test("keeps every directory entry and its detail link in the Markdown rendition", async () => {
  const view = buildApiReferenceView({ document: JSON.parse(fixtureJson) as OpenAPIV3_1.Document });
  const markup = renderToStaticMarkup(createElement(ApiReferenceIndex, { view }));
  const markdown = await convertHtmlToMarkdown({
    sourceUrl: "https://example.test/docs/api",
    html: `<html><body><main><h1>${view.title}</h1>${markup}</main></body></html>`,
  });

  expect(markdown).not.toBeNull();
  for (const operation of view.groups.flatMap((group) => group.operations)) {
    expect(markdown).toContain(operation.summary);
    expect(markdown).toContain(operation.path);
    expect(markdown).toContain(`${apiOperationPathname(operation.operationId)}.md`);
  }
});
