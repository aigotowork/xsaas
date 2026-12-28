/// <reference types="@cloudflare/vitest-plugin/types" />

import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import { ContractProcedure, type ContractRouterClient } from "@orpc/contract";
import { ResponseValidationPlugin } from "@orpc/contract/plugins";
import { OpenAPILink } from "@orpc/openapi-client/fetch";
import { env } from "cloudflare:workers";
import { createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import { expect, test } from "vitest";
import { API_V1_BASE_PATH } from "@xsaas/app/config/constants.ts";
import { BROWSER_RPC_BASE_PATH } from "@xsaas/saas-server/contracts/browser-http.ts";
import { SERVER_ACTION_BODY_SIZE_LIMIT } from "@xsaas/saas-server/contracts/policy.ts";
import { z } from "@xsaas/saas-server/contracts/validation.ts";
import { exampleArticlesSchema, exampleContract } from "@xsaas/app/contracts/library.ts";
import { createExampleHttpApplication } from "@xsaas/app/server/http.ts";

const ORIGIN = "https://library.example.test";
const ARTICLES_PATH = `${API_V1_BASE_PATH}/articles`;
// REST carries ISO strings; decode inside native response validation before enforcing the domain Date.
const restArticlesSchema = exampleArticlesSchema.extend({
  observedAt: z.iso.datetime().transform((value) => new Date(value)),
}).pipe(exampleArticlesSchema);
const restResponseContract = {
  listExampleArticles: new ContractProcedure({
    ...exampleContract.listExampleArticles["~orpc"],
    outputSchema: restArticlesSchema,
  }),
};

test("generated REST and browser RPC call the native selected service with typed Date output", async () => {
  const fixture = application();
  const rest = restClient({ fetch: fixture.fetch });
  const browser: ContractRouterClient<typeof exampleContract> = createORPCClient(new RPCLink({
    url: `${ORIGIN}${BROWSER_RPC_BASE_PATH}`,
    async fetch(input, init) {
      const request = new Request(input, init);
      request.headers.set("origin", ORIGIN);
      return fixture.fetch(request);
    },
  }));
  const publicResult = await rest.listExampleArticles({});
  const browserResult = await browser.listExampleArticles({});
  expect(publicResult.observedAt).toBeInstanceOf(Date);
  expect(Number.isFinite(publicResult.observedAt.getTime())).toBe(true);
  expect(browserResult.observedAt).toBeInstanceOf(Date);
  expect(Number.isFinite(browserResult.observedAt.getTime())).toBe(true);
  expect(publicResult.application).toBe("example");
  expect(browserResult.articles).toEqual(publicResult.articles);
  expect(publicResult.articles.map((article) => article.id)).toEqual(["field-notes"]);
  expect(fixture.requests).toEqual([
    { method: "GET", pathname: ARTICLES_PATH },
    { method: "POST", pathname: `${BROWSER_RPC_BASE_PATH}/listExampleArticles` },
  ]);
});

test.each([
  { name: "missing observation time", replacement: { observedAt: undefined } },
  { name: "non-string observation time", replacement: { observedAt: 123 } },
  { name: "invalid ISO observation time", replacement: { observedAt: "2026-11-01" } },
  { name: "invalid application identity", replacement: { application: 123 } },
])("REST response validation rejects $name from an actual service response", async ({ replacement }) => {
  const fixture = application();
  const rest = restClient({
    async fetch(input, init) {
      const response = await fixture.fetch(input, init);
      expect(response.status).toBe(200);
      const body = z.record(z.string(), z.unknown()).parse(await response.json());
      return Response.json({ ...body, ...replacement });
    },
  });
  await expect(rest.listExampleArticles({})).rejects.toThrow("Server response output does not match expected schema");
  expect(fixture.requests).toEqual([{ method: "GET", pathname: ARTICLES_PATH }]);
});

test("the selected anonymous projection retains same-origin, media and body admission", async () => {
  const fixture = application();
  for (const input of [
    { origin: undefined, mediaType: "application/json", body: "{", status: 403 },
    { origin: "https://foreign.example.test", mediaType: "application/json", body: "{", status: 403 },
    { origin: ORIGIN, mediaType: "text/plain", body: "{}", status: 415 },
    { origin: ORIGIN, mediaType: "application/json", body: " ".repeat(SERVER_ACTION_BODY_SIZE_LIMIT + 1), status: 413 },
  ]) {
    const headers = new Headers({ "content-type": input.mediaType });
    if (input.origin) {
      headers.set("origin", input.origin);
    }
    const response = await fixture.fetch(new Request(`${ORIGIN}${BROWSER_RPC_BASE_PATH}/listExampleArticles`, { method: "POST", headers, body: input.body }));
    expect(response.status).toBe(input.status);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  }
});

test("unselected account, commerce and privileged operations have no routes even with claimed credentials", async () => {
  const fixture = application();
  for (const pathname of ["/api/v1/users", "/api/admin/v1/users", `${BROWSER_RPC_BASE_PATH}/getNotificationInbox`, `${BROWSER_RPC_BASE_PATH}/getUsers`, `${BROWSER_RPC_BASE_PATH}/getBillingCatalogOffers`, `${BROWSER_RPC_BASE_PATH}/startBillingCheckout`]) {
    const response = await fixture.fetch(new Request(`${ORIGIN}${pathname}`, {
      method: "POST", headers: { origin: ORIGIN, cookie: "forged=admin", authorization: "Bearer forged", "content-type": "application/json" }, body: '{"json":{}}',
    }));
    expect({ pathname, status: response.status }).toEqual({ pathname, status: 404 });
  }
});

function restClient({ fetch }: Pick<ReturnType<typeof application>, "fetch">): ContractRouterClient<typeof exampleContract> {
  return createORPCClient(new OpenAPILink(exampleContract, {
    url: ORIGIN,
    plugins: [new ResponseValidationPlugin(restResponseContract)],
    fetch,
  }));
}

function application() {
  const app = createExampleHttpApplication();
  const requests: { method: string; pathname: string }[] = [];
  return {
    requests,
    async fetch(input: RequestInfo | URL, init?: RequestInit) {
      const request = new Request(input, init);
      requests.push({ method: request.method, pathname: new URL(request.url).pathname });
      const context = createExecutionContext();
      const response = await app.fetch(request, env, context);
      await waitOnExecutionContext(context);
      return response;
    },
  };
}
