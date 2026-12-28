/// <reference types="@cloudflare/vitest-plugin/types" />

/** @aiPurpose Exercise resilient Library reads and commands through native cookie HTTP and real D1. */
import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import type { ContractRouterClient } from "@orpc/contract";
import { env } from "cloudflare:workers";
import { createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import { eq } from "drizzle-orm";
import { parseSetCookieHeader } from "better-auth/cookies";
import { afterEach, expect, test, vi } from "vitest";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { passwordIdentityContract } from "@xsaas/saas-server/contracts/browser/password-identity.ts";
import { BROWSER_RPC_BASE_PATH } from "@xsaas/saas-server/contracts/browser-http.ts";
import { browserRpcSerialization } from "@xsaas/saas-server/contracts/browser-rpc-serialization.ts";
import { hashPassword } from "@xsaas/saas-server/runtime/utils/password-hasher.ts";
import { accountTable, authSessionTable, teamMembershipTable, teamTable, userTable } from "@xsaas/app/db/schema.ts";
import { workspaceLibraryContract, adminLibraryContract } from "@xsaas/app/contracts/workspace-library.ts";
import { createExampleHttpApplication } from "@xsaas/app/server/http.ts";
import { SITE_URL } from "@xsaas/app/config/constants.ts";
import { SEO_DIRECTORY_MAX_CANDIDATES } from "@xsaas/app/config/constants/seo.ts";
import { createLibraryRepo } from "@xsaas/app/server/repo/index.ts";

const publication = vi.hoisted((): PublicationControl => ({ mode: "current" }));

// Only the file inventory varies: native Content, auth, Team, repository and HTTP all execute.
vi.mock("virtual:content-manifest", async (importOriginal) => {
  const { default: manifest } = await importOriginal<typeof import("virtual:content-manifest")>();
  return {
    default: {
      ...manifest,
      get entries() {
        if (publication.mode === "withdrawn") {
          return [];
        }
        if (publication.mode === "over-budget") {
          const template = manifest.entries[0];
          if (!template) {
            throw new Error("A real publication entry is required for the budget control");
          }
          return [...manifest.entries, ...Array.from({ length: SEO_DIRECTORY_MAX_CANDIDATES + 1 }, (_, index) => ({ ...template, id: `budget-${index}`, slug: `budget-${index}` }))];
        }
        return manifest.entries;
      },
    },
  };
});

afterEach(() => {
  publication.mode = "current";
});

const ORIGIN = new URL(SITE_URL).origin;
const contract = { ...workspaceLibraryContract, ...adminLibraryContract, signIn: passwordIdentityContract.signIn };

test("native password cookies authorize real Team/Content writes, revocation and staff demotion", async () => {
  const db = getDB();
  const member = await account(false);
  const staff = await account(true);
  const history = { subscriptionPlanId: "retired-plan-snapshot", subscriptionInterval: "year", subscriptionAddonIds: { "retired-addon": 2 } } as const;
  const [workspace, foreign] = await db.insert(teamTable).values([
    { name: "Member library", slug: `member-${crypto.randomUUID()}`, ...history },
    { name: "Foreign library", slug: `foreign-${crypto.randomUUID()}` },
  ]).returning();
  const [membership] = await db.insert(teamMembershipTable).values({ teamId: workspace.id, userId: member.id, roleId: "guest", isSystemRole: 1, isActive: 1 }).returning();
  const memberBrowser = browser();
  await memberBrowser.client.signIn({ email: member.email, password: "password" });
  expect(memberBrowser.cookies.size).toBeGreaterThan(0);
  const choices = await memberBrowser.client.getExampleLibraryChoices({ workspaceId: workspace.id });
  expect(choices.articles).not.toHaveLength(0);
  const created = await memberBrowser.client.createExampleLibraryEntry({ workspaceId: workspace.id, reference: choices.articles[0].reference, note: "Native guest notes" });
  expect(created.createdByUserId).toBe(member.id);
  expect(created.createdAt).toBeInstanceOf(Date);
  expect(await db.query.teamTable.findFirst({ where: { id: workspace.id } })).toMatchObject(history);
  await expect(memberBrowser.client.getExampleLibraryEntry({ workspaceId: foreign.id, entryId: created.id })).rejects.toMatchObject({ code: "NOT_FOUND" });
  await expect(memberBrowser.client.adminListExampleLibraryEntries({ workspaceId: workspace.id })).rejects.toMatchObject({ code: "FORBIDDEN" });
  const staffBrowser = browser();
  await staffBrowser.client.signIn({ email: staff.email, password: "password" });
  const edited = await staffBrowser.client.adminUpdateExampleLibraryEntry({ workspaceId: workspace.id, entryId: created.id, expectedRevision: 1, note: "Reviewed by staff" });
  expect(edited.revision).toBe(2);
  expect((await memberBrowser.client.getExampleLibraryEntry({ workspaceId: workspace.id, entryId: created.id })).note).toBe("Reviewed by staff");
  await db.update(userTable).set({ role: "user" }).where(eq(userTable.id, staff.id));
  await expect(staffBrowser.client.adminDeleteExampleLibraryEntry({ workspaceId: workspace.id, entryId: created.id, expectedRevision: 2 })).rejects.toMatchObject({ code: "FORBIDDEN" });
  await db.update(teamMembershipTable).set({ isActive: 0 }).where(eq(teamMembershipTable.id, membership.id));
  await expect(memberBrowser.client.listExampleLibraryEntries({ workspaceId: workspace.id })).rejects.toMatchObject({ code: "NOT_FOUND" });
  await db.delete(authSessionTable).where(eq(authSessionTable.userId, member.id));
  // Admission rejects before the procedure; native oRPC projects the HTTP 401 as UNAUTHORIZED.
  await expect(memberBrowser.client.listExampleLibraryEntries({ workspaceId: workspace.id })).rejects.toMatchObject({ code: "UNAUTHORIZED", status: 401 });
});

test("an unobserved mutation response does not erase its committed row or permit an automatic replacement", async () => {
  const db = getDB();
  const actor = await account(false);
  const [workspace] = await db.insert(teamTable).values({ name: "Recovery library", slug: `recovery-${crypto.randomUUID()}` }).returning();
  await db.insert(teamMembershipTable).values({ userId: actor.id, teamId: workspace.id, roleId: "member", isSystemRole: 1, isActive: 1 });
  const fixture = browser();
  await fixture.client.signIn({ email: actor.email, password: "password" });
  const { articles } = await fixture.client.getExampleLibraryChoices({ workspaceId: workspace.id });
  const command = { workspaceId: workspace.id, reference: articles[0].reference, note: "Original command" };
  fixture.loseNextMutationResponse();
  await expect(fixture.client.createExampleLibraryEntry(command)).rejects.toBeDefined();
  expect(fixture.mutationRequests()).toBe(1);
  publication.mode = "over-budget";
  const current = await fixture.client.findExampleSavedReference({ workspaceId: command.workspaceId, reference: command.reference });
  expect(current).toMatchObject({ reference: command.reference, note: command.note, revision: 1, content: { state: "unresolved" } });
  expect(fixture.mutationRequests()).toBe(1);
});

test("native Content budget failure preserves member/staff notes, CAS and tenant authority while new choices fail closed", async () => {
  const db = getDB();
  const member = await account(false);
  const staff = await account(true);
  const [workspace, foreign] = await db.insert(teamTable).values([
    { name: "Resilient library", slug: `resilient-${crypto.randomUUID()}` },
    { name: "Foreign library", slug: `foreign-${crypto.randomUUID()}` },
  ]).returning();
  await db.insert(teamMembershipTable).values({ teamId: workspace.id, userId: member.id, roleId: "guest", isSystemRole: 1, isActive: 1 });
  const memberBrowser = browser();
  const staffBrowser = browser();
  await memberBrowser.client.signIn({ email: member.email, password: "password" });
  await staffBrowser.client.signIn({ email: staff.email, password: "password" });
  const { articles } = await memberBrowser.client.getExampleLibraryChoices({ workspaceId: workspace.id });
  const command = { workspaceId: workspace.id, reference: articles[0].reference, note: "Durable notes" };
  const entry = await memberBrowser.client.createExampleLibraryEntry(command);
  const key = { workspaceId: workspace.id, entryId: entry.id };
  publication.mode = "over-budget";
  const expected = { ...entry, content: { state: "unresolved" } };
  expect(await memberBrowser.client.getExampleLibraryEntry(key)).toEqual(expected);
  expect(await memberBrowser.client.listExampleLibraryEntries({ workspaceId: workspace.id })).toEqual({ items: [expected], nextCursor: null });
  expect(await staffBrowser.client.adminGetExampleLibraryEntry(key)).toEqual(expected);
  expect(await staffBrowser.client.adminListExampleLibraryEntries({ workspaceId: workspace.id })).toEqual({ items: [expected], nextCursor: null });
  await expect(memberBrowser.client.getExampleLibraryChoices({ workspaceId: workspace.id })).rejects.toMatchObject({ code: "SERVICE_UNAVAILABLE" });
  await expect(memberBrowser.client.createExampleLibraryEntry(command)).rejects.toMatchObject({ code: "SERVICE_UNAVAILABLE" });
  await expect(memberBrowser.client.getExampleLibraryEntry({ workspaceId: foreign.id, entryId: entry.id })).rejects.toMatchObject({ code: "NOT_FOUND" });
  const edited = await memberBrowser.client.updateExampleLibraryEntry({ ...key, expectedRevision: 1, note: "Edited during outage" });
  expect(edited).toMatchObject({ id: entry.id, revision: 2, note: "Edited during outage" });
  await expect(staffBrowser.client.adminUpdateExampleLibraryEntry({ ...key, expectedRevision: 1, note: "Stale staff edit" })).rejects.toMatchObject({ code: "CONFLICT" });
  expect((await staffBrowser.client.adminGetExampleLibraryEntry(key)).note).toBe(edited.note);
  publication.mode = "withdrawn";
  expect(await memberBrowser.client.getExampleLibraryEntry(key)).toEqual({ ...edited, content: { state: "unavailable" } });
  await expect(memberBrowser.client.createExampleLibraryEntry(command)).rejects.toMatchObject({ code: "NOT_FOUND" });
  publication.mode = "current";
  expect((await memberBrowser.client.getExampleLibraryEntry(key)).content).toEqual({ state: "available", title: articles[0].title, pathname: articles[0].pathname });
  publication.mode = "over-budget";
  expect(await staffBrowser.client.adminDeleteExampleLibraryEntry({ ...key, expectedRevision: 2 })).toEqual({ deleted: true, entryId: entry.id });
  expect(await memberBrowser.client.findExampleSavedReference({ workspaceId: workspace.id, reference: entry.reference })).toBeNull();
});

test("retired locale rows pass native HTTP output and lookup validation but cannot be newly created", async () => {
  const db = getDB();
  const member = await account(false);
  const staff = await account(true);
  const [workspace] = await db.insert(teamTable).values({ name: "Historical library", slug: `historical-${crypto.randomUUID()}` }).returning();
  const [membership] = await db.insert(teamMembershipTable).values({ teamId: workspace.id, userId: member.id, roleId: "guest", isSystemRole: 1, isActive: 1 }).returning();
  const memberBrowser = browser();
  const staffBrowser = browser();
  await memberBrowser.client.signIn({ email: member.email, password: "password" });
  await staffBrowser.client.signIn({ email: staff.email, password: "password" });
  const { articles } = await memberBrowser.client.getExampleLibraryChoices({ workspaceId: workspace.id });
  const reference = { ...articles[0].reference, contentLocale: "retired-Latn" };
  const repo = createLibraryRepo({ db });
  // Persist the pre-existing fact through the storage port; creation policy belongs to the service.
  const entry = await repo.create({ workspaceId: workspace.id, reference, note: "Historical notes", actorId: member.id, now: new Date() });
  if (!entry) {
    throw new Error("A historical row must exist");
  }
  const key = { workspaceId: workspace.id, entryId: entry.id };
  const expected = { ...entry, content: { state: "unavailable" } };
  expect(await memberBrowser.client.getExampleLibraryEntry(key)).toEqual(expected);
  expect(await memberBrowser.client.listExampleLibraryEntries({ workspaceId: workspace.id })).toEqual({ items: [expected], nextCursor: null });
  expect(await memberBrowser.client.findExampleSavedReference({ workspaceId: workspace.id, reference })).toEqual(expected);
  expect(await staffBrowser.client.adminGetExampleLibraryEntry(key)).toEqual(expected);
  expect(await staffBrowser.client.adminListExampleLibraryEntries({ workspaceId: workspace.id })).toEqual({ items: [expected], nextCursor: null });
  const rejected = await memberBrowser.fetch(new Request(`${ORIGIN}${BROWSER_RPC_BASE_PATH}/createExampleLibraryEntry`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ json: { workspaceId: workspace.id, reference, note: "Cannot add a retired locale" } }),
  }));
  expect(rejected.status).toBe(400);
  expect((await repo.list({ workspaceId: workspace.id, limit: 50 })).entries).toEqual([entry]);
  const edited = await memberBrowser.client.updateExampleLibraryEntry({ ...key, expectedRevision: 1, note: "Historical edit" });
  expect(edited).toMatchObject({ reference, note: "Historical edit", revision: 2 });
  const reviewed = await staffBrowser.client.adminUpdateExampleLibraryEntry({ ...key, expectedRevision: 2, note: "Historical review" });
  expect(reviewed).toMatchObject({ reference, note: "Historical review", revision: 3 });
  await expect(memberBrowser.client.deleteExampleLibraryEntry({ ...key, expectedRevision: 2 })).rejects.toMatchObject({ code: "CONFLICT" });
  await db.update(teamMembershipTable).set({ isActive: 0 }).where(eq(teamMembershipTable.id, membership.id));
  await expect(memberBrowser.client.findExampleSavedReference({ workspaceId: workspace.id, reference })).rejects.toMatchObject({ code: "NOT_FOUND" });
  expect(await staffBrowser.client.adminDeleteExampleLibraryEntry({ ...key, expectedRevision: 3 })).toEqual({ deleted: true, entryId: entry.id });
});

async function account(admin: boolean) {
  const db = getDB();
  const email = `${crypto.randomUUID()}@example.test`;
  const [user] = await db.insert(userTable).values({ email, emailVerified: true, emailVerifiedAt: new Date(), role: admin ? "admin" : "user" }).returning();
  await db.insert(accountTable).values({ userId: user.id, accountId: user.id, providerId: "credential", password: await hashPassword({ password: "password" }) });
  return { id: user.id, email };
}

function browser() {
  const app = createExampleHttpApplication();
  const cookies = new Map<string, string>();
  let loseResponse = false;
  let mutations = 0;
  async function fetch({ input, init }: { input: RequestInfo | URL; init?: RequestInit }) {
    const request = new Request(input, init);
    request.headers.set("origin", ORIGIN);
    request.headers.set("cookie", Array.from(cookies, ([name, value]) => `${name}=${encodeURIComponent(value)}`).join("; "));
    const context = createExecutionContext();
    const response = await app.fetch(request, env, context);
    await waitOnExecutionContext(context);
    for (const cookie of response.headers.getSetCookie()) {
      for (const [name, attributes] of parseSetCookieHeader(cookie)) {
        const expired = attributes["max-age"] !== undefined ? attributes["max-age"] <= 0 : attributes.expires !== undefined && attributes.expires.getTime() <= Date.now();
        if (expired) {
          cookies.delete(name);
        } else {
          cookies.set(name, attributes.value ?? "");
        }
      }
    }
    if (new URL(request.url).pathname.endsWith("/createExampleLibraryEntry")) {
      mutations += 1;
      if (loseResponse) {
        loseResponse = false;
        expect(response.status).toBe(200);
        throw new TypeError("The original committed response was not delivered");
      }
    }
    return response;
  }
  const client: ContractRouterClient<typeof contract> = createORPCClient(new RPCLink({
    ...browserRpcSerialization,
    method: "POST",
    url: `${ORIGIN}${BROWSER_RPC_BASE_PATH}`,
    fetch: (input, init) => fetch({ input, init }),
  }));
  return { client, cookies, fetch: (input: RequestInfo | URL) => fetch({ input }), loseNextMutationResponse: () => { loseResponse = true; }, mutationRequests: () => mutations };
}

interface PublicationControl {
  mode: "current" | "withdrawn" | "over-budget";
}
