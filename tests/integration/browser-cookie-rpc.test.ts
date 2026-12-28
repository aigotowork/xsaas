/// <reference types="@cloudflare/vitest-plugin/types" />

import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import type { ContractRouterClient } from "@orpc/contract";
import { env } from "cloudflare:workers";
import { createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import { eq } from "drizzle-orm";
import { expect, test } from "vitest";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { authSessionTable, userTable } from "@xsaas/saas-server/modules/identity/storage/user-schema.ts";
import { ROLES_ENUM } from "@xsaas/saas-server/modules/identity/policy/roles.ts";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { SERVER_ACTION_BODY_SIZE_LIMIT } from "@xsaas/app/config/constants.ts";
import { BROWSER_RPC_BASE_PATH } from "@xsaas/saas-server/contracts/browser-http.ts";
import { notificationBrowserContract } from "@xsaas/saas-server/contracts/browser/notifications.ts";
import { administrationContract } from "@xsaas/saas-server/contracts/browser/administration.ts";
import { notificationBrowserRouter } from "@xsaas/saas-server/runtime/http/browser/operations/notifications.ts";
import { administrationUsersRouter } from "@xsaas/saas-server/runtime/http/browser/operations/administration/queries/users.ts";
import { createBrowserRpcRoutes } from "@xsaas/saas-server/runtime/http/runtime/contracts/browser-rpc-routes.ts";
import { createBrowserHttpOperation } from "@xsaas/saas-server/runtime/http/runtime/browser-operation.ts";
import { createApplicationHttpOperationDependencies } from "@xsaas/saas-server/composition/http-operation.ts";
import { createApplicationNotificationService } from "@xsaas/saas-server/composition/communications/notifications.ts";
import { createApplicationUserAdministration } from "@xsaas/saas-server/composition/identity/index.ts";
import { createNativeSession } from "./helpers/session-probe.ts";

const ORIGIN = "https://cookie-rpc.example.test";
const contract = { ...notificationBrowserContract, getUsers: administrationContract.getUsers };

test("a signed native D1 session reads its own inbox over the real RPC codec", async () => {
  const { cookie } = await account();
  const fixture = transport();
  const { client, responses } = fixture.client({ cookie });
  const result = await client.getNotificationInbox({ locale: DEFAULT_LOCALE });
  expect(result.page.items).toEqual([]);
  expect(result.unreadCount).toBe(0);
  expect(responses.at(-1)?.status).toBe(200);
  expect(responses.at(-1)?.headers.get("cache-control")).toBe("private, no-store");
  expect(fixture.providerCalls()).toBe(1);
});

test("anonymous, cross-origin and bearer requests fail before constructing services", async () => {
  const { cookie } = await account();
  for (const [headers, status] of [
    [{}, 401],
    [{ cookie, origin: "https://foreign.example.test" }, 403],
    [{ cookie, authorization: "Bearer forbidden-on-cookie-transport" }, 400],
  ] as const) {
    const fixture = transport();
    const { client, responses } = fixture.client(headers);
    await expect(client.getNotificationInbox({ locale: DEFAULT_LOCALE })).rejects.toBeDefined();
    expect(responses.at(-1)?.status).toBe(status);
    expect(fixture.providerCalls()).toBe(0);
  }
});

test("a live D1 demotion invalidates staff admission while the signed session remains usable", async () => {
  const { user, cookie } = await account({ admin: true });
  const fixture = transport();
  const { client, responses } = fixture.client({ cookie });
  await client.getUsers({ page: 1 });
  expect(responses.at(-1)?.status).toBe(200);
  await getDB().update(userTable).set({ role: ROLES_ENUM.USER }).where(eq(userTable.id, user.id));
  const admittedBeforeDemotion = fixture.providerCalls();
  await expect(client.getUsers({ page: 1 })).rejects.toBeDefined();
  expect(responses.at(-1)?.status).toBe(403);
  expect(fixture.providerCalls()).toBe(admittedBeforeDemotion);
  expect((await client.getNotificationInbox({ locale: DEFAULT_LOCALE })).unreadCount).toBe(0);
});

test("revoking the real native session removes cookie access immediately", async () => {
  const { cookie, session } = await account();
  await getDB().delete(authSessionTable).where(eq(authSessionTable.id, session.id));
  const fixture = transport();
  const { client, responses } = fixture.client({ cookie });
  await expect(client.getNotificationInbox({ locale: DEFAULT_LOCALE })).rejects.toBeDefined();
  expect(responses.at(-1)?.status).toBe(401);
  expect(fixture.providerCalls()).toBe(0);
});

test("body and origin limits use the original admission policy before decoding or service I/O", async () => {
  const { cookie } = await account();
  const fixture = transport();
  for (const input of [
    { origin: "https://foreign.example.test", contentType: "application/json", body: "{", status: 403 },
    { origin: ORIGIN, contentType: "text/plain", body: "{}", status: 415 },
    { origin: ORIGIN, contentType: "application/json", body: " ".repeat(SERVER_ACTION_BODY_SIZE_LIMIT + 1), status: 413 },
  ]) {
    const response = await fixture.fetch(new Request(`${ORIGIN}${BROWSER_RPC_BASE_PATH}/getNotificationInbox`, {
      method: "POST", headers: { cookie, origin: input.origin, "content-type": input.contentType }, body: input.body,
    }));
    expect(response.status).toBe(input.status);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  }
  expect(fixture.providerCalls()).toBe(0);
});

async function account({ admin = false }: { admin?: boolean } = {}) {
  const [user] = await getDB().insert(userTable).values({ email: `${crypto.randomUUID()}@example.test`, emailVerified: true, role: admin ? ROLES_ENUM.ADMIN : ROLES_ENUM.USER }).returning();
  return { user, ...await createNativeSession(user.id) };
}

function transport() {
  let providerCalls = 0;
  const app = createBrowserRpcRoutes({
    router: { ...notificationBrowserRouter, ...administrationUsersRouter },
    guard: createBrowserHttpOperation(createApplicationHttpOperationDependencies()),
    createContext() {
      providerCalls += 1;
      return { notificationInbox: createApplicationNotificationService().inbox, users: createApplicationUserAdministration() };
    },
  });
  async function fetchRequest(request: Request) {
    const context = createExecutionContext();
    const response = await app.fetch(request, env, context);
    await waitOnExecutionContext(context);
    return response;
  }
  return {
    fetch: fetchRequest,
    providerCalls: () => providerCalls,
    client({ cookie, origin = ORIGIN, authorization }: { cookie?: string; origin?: string; authorization?: string } = {}) {
      const responses: Response[] = [];
      const client: ContractRouterClient<typeof contract> = createORPCClient(new RPCLink({
        url: `${ORIGIN}${BROWSER_RPC_BASE_PATH}`,
        async fetch(input, init) {
          const request = new Request(input, init);
          request.headers.set("origin", origin);
          if (cookie) {
            request.headers.set("cookie", cookie);
          }
          if (authorization) {
            request.headers.set("authorization", authorization);
          }
          const response = await fetchRequest(request);
          responses.push(response.clone());
          return response;
        },
      }));
      return { client, responses };
    },
  };
}
