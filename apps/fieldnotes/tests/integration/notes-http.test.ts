/// <reference types="@cloudflare/vitest-plugin/types" />

import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import type { ContractRouterClient } from "@orpc/contract";
import { env } from "cloudflare:workers";
import { createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import { and, eq } from "drizzle-orm";
import { expect, test } from "vitest";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { SITE_URL } from "@xsaas/app/config/constants.ts";
import { browserActionContract } from "@xsaas/app/generated/browser/contract.ts";
import { accountTable, emailMessageTable, emailRequestTable, noteTable, teamMembershipTable, teamTable, userTable } from "@xsaas/app/db/schema.ts";
import { createFieldnotesHttpApplication } from "@xsaas/app/server/http.ts";
import { BROWSER_RPC_BASE_PATH } from "@xsaas/saas-server/contracts/browser-http.ts";
import { browserRpcSerialization } from "@xsaas/saas-server/contracts/browser-rpc-serialization.ts";
import { hashPassword } from "@xsaas/saas-server/runtime/utils/password-hasher.ts";
import type { BrowserSessionResponse } from "@xsaas/saas-server/modules/api/schemas/browser-bootstrap.schema.ts";
import { fieldnotesPassword } from "../fixtures/accounts.ts";

const origin = new URL(SITE_URL).origin;

test("uses real signup mail and its verification cookie to provision a personal workspace", async () => {
  const db = getDB();
  const browser = nativeBrowser();
  const email = `signup-${crypto.randomUUID()}@fieldnotes.test`;

  await expect(browser.rpc.signUp({ firstName: "Notes", lastName: "Owner", email, password: fieldnotesPassword }))
    .resolves.toMatchObject({ success: true, verificationRequired: true });
  expect(await browser.session()).toBeNull();
  const [user] = await db.select({ id: userTable.id, emailVerified: userTable.emailVerified })
    .from(userTable).where(eq(userTable.email, email));
  expect(user.emailVerified).toBe(false);
  expect(await db.select({ id: teamTable.id }).from(teamTable).where(eq(teamTable.personalOwnerId, user.id))).toEqual([]);

  const [mail] = await db.select({ preparedKey: emailRequestTable.preparedKey, submission: emailMessageTable.submission })
    .from(emailMessageTable).innerJoin(emailRequestTable, eq(emailRequestTable.messageId, emailMessageTable.id))
    .where(and(eq(emailMessageTable.recipientAddress, email), eq(emailMessageTable.activityType, "email-verification")));
  if (!mail?.preparedKey) {
    throw new Error("Signup did not admit any verification email");
  }
  expect(mail.submission).toBe("simulated");
  const artifact = await env.R2_BUCKET.get(mail.preparedKey);
  if (!artifact) {
    throw new Error("The admitted verification email has no prepared artifact");
  }
  const { text } = await artifact.json<{ text: string }>();
  const proof = [...text.matchAll(/https?:\/\/[^\s]+/g)].map(([link]) => new URL(link))
    .find((url) => url.origin === origin && url.pathname.endsWith("/verify-email") && url.searchParams.has("token"));
  const token = proof?.searchParams.get("token");
  if (!token) {
    throw new Error("No verification token in the real Fieldnotes email");
  }

  await expect(browser.rpc.verifyEmail({ token })).resolves.toEqual({ success: true });
  expect((await browser.session())?.user).toMatchObject({ id: user.id, email, emailVerified: true });
  const workspaceId = await browser.personalWorkspace();
  expect(await db.select({ id: teamTable.id }).from(teamTable).where(eq(teamTable.personalOwnerId, user.id))).toEqual([{ id: workspaceId }]);
  await expect(browser.rpc.createNote({ workspaceId, title: "First note", body: "Verified author" })).resolves.toMatchObject({ revision: 0 });
});

test("authorizes only live personal membership and applies workspace-scoped compare-and-swap", async () => {
  const db = getDB();
  const member = await account("user");
  const other = await account("user");
  const browser = nativeBrowser();
  const otherBrowser = nativeBrowser();
  await browser.rpc.signIn({ email: member.email, password: fieldnotesPassword });
  await otherBrowser.rpc.signIn({ email: other.email, password: fieldnotesPassword });
  const workspaceId = await browser.personalWorkspace();
  const foreignId = await otherBrowser.personalWorkspace();
  expect(workspaceId).not.toBe(foreignId);

  const [shared] = await db.insert(teamTable).values({ name: "Shared fixture", slug: crypto.randomUUID(), cancelAtPeriodEnd: 0 }).returning();
  await db.insert(teamMembershipTable).values({
    teamId: shared.id, userId: member.id, roleId: "owner", isActive: 1, isSystemRole: 1,
  });

  const input = { workspaceId, title: "Field notes", body: "First" };
  const note = await browser.rpc.createNote(input);
  expect(note.revision).toBe(0);
  await expect(browser.rpc.updateNote({ ...input, id: note.id, revision: 0, body: "Updated" })).resolves.toMatchObject({ revision: 1, body: "Updated" });
  await expect(browser.rpc.updateNote({ ...input, id: note.id, revision: 0, body: "Stale draft" })).rejects.toMatchObject({ code: "CONFLICT" });
  for (const refused of [shared.id, foreignId]) {
    await expect(browser.rpc.listNotes({ workspaceId: refused })).rejects.toMatchObject({ status: 403 });
    await expect(browser.rpc.createNote({ ...input, workspaceId: refused })).rejects.toMatchObject({ status: 403 });
  }
  await expect(otherBrowser.rpc.updateNote({ ...input, workspaceId: foreignId, id: note.id, revision: 1 })).rejects.toMatchObject({ code: "CONFLICT" });
  expect(await db.select({ body: noteTable.body, revision: noteTable.revision }).from(noteTable).where(eq(noteTable.workspaceId, workspaceId))).toEqual([{ body: "Updated", revision: 1 }]);
  await db.update(teamMembershipTable).set({ isActive: 0 }).where(eq(teamMembershipTable.userId, member.id));
  await db.update(userTable).set({ bannedAt: new Date() }).where(eq(userTable.id, member.id));
  await expect(browser.rpc.listNotes({ workspaceId })).rejects.toMatchObject({ status: 401 });
});

test("the same staff cookie loses access after primary D1 demotion", async () => {
  const db = getDB();
  const staff = await account("admin");
  const browser = nativeBrowser();
  await browser.rpc.signIn({ email: staff.email, password: fieldnotesPassword });
  expect((await browser.rpc.listFieldnotesUsers({ page: 1 })).users).toContainEqual({ id: staff.id, email: staff.email });
  await db.update(userTable).set({ role: "user" }).where(eq(userTable.id, staff.id));
  await expect(browser.rpc.listFieldnotesUsers({ page: 1 })).rejects.toMatchObject({ status: 403 });
});

test("the selected D1 contains the Fieldnotes lineage and none of the sibling application tables", async () => {
  const rows = await env.D1_DB.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all<{ name: string }>();
  const names = rows.results.map(({ name }) => name);
  expect(names).toContain("example_note");
  expect(names).toContain("email_message");
  expect(names).not.toContain("example_library_entry");
  expect(names).not.toContain("cms_entry");
  expect(names).not.toContain("billing_grant");
});

async function account(role: "user" | "admin") {
  const db = getDB();
  const email = `${crypto.randomUUID()}@fieldnotes.test`;
  const [user] = await db.insert(userTable).values({ email, role, emailVerified: true, emailVerifiedAt: new Date() }).returning();
  await db.insert(accountTable).values({ userId: user.id, accountId: user.id, providerId: "credential", password: await hashPassword({ password: fieldnotesPassword }) });
  return { id: user.id, email };
}

function nativeBrowser() {
  const app = createFieldnotesHttpApplication();
  const cookies = new Map<string, string>();
  async function send(request: Request) {
    const headers = new Headers(request.headers);
    if (cookies.size) {
      headers.set("cookie", [...cookies.values()].join("; "));
    }
    const context = createExecutionContext();
    const response = await app.fetch(new Request(request, { headers }), env, context);
    await waitOnExecutionContext(context);
    for (const setCookie of response.headers.getSetCookie()) {
      const cookie = setCookie.split(";")[0];
      cookies.set(cookie.slice(0, cookie.indexOf("=")), cookie);
    }
    return response;
  }
  const rpc: ContractRouterClient<typeof browserActionContract> = createORPCClient(new RPCLink({
    url: origin + BROWSER_RPC_BASE_PATH, headers: { origin }, fetch: send, ...browserRpcSerialization,
  }));
  async function session() {
    const response = await send(new Request(new URL("/api/get-session", origin)));
    expect(response.status).toBe(200);
    const body: BrowserSessionResponse = await response.json();
    return body.session;
  }
  return {
    rpc,
    session,
    async personalWorkspace() {
      const current = await session();
      if (!current?.selectedTeam) {
        throw new Error("The native session has no selected workspace");
      }
      expect(current.teams).toContainEqual(expect.objectContaining({ id: current.selectedTeam, kind: "personal" }));
      return current.selectedTeam;
    },
  };
}
