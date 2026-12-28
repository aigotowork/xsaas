/// <reference types="@cloudflare/vitest-plugin/types" />

/** @aiPurpose Check durable identity, workspace isolation and revision concurrency in real D1. */
import { eq } from "drizzle-orm";
import { expect, test } from "vitest";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { userTable, teamTable } from "@xsaas/app/db/schema.ts";
import { createLibraryRepo } from "@xsaas/app/server/repo/index.ts";
import type { LibraryReference } from "@xsaas/app/contracts/workspace-library.ts";

const reference: LibraryReference = { source: { kind: "mdx", sourceId: "guides", recordId: "field-notes" }, contentLocale: "en" };

test("real D1 enforces workspace uniqueness and CAS without changing another tenant", async () => {
  const { db, repo, actor, first, second } = await fixture();
  const now = new Date();
  const input = { workspaceId: first.id, reference, note: "First", actorId: actor.id, now };
  const results = await Promise.all([repo.create(input), repo.create(input)]);
  expect(results.filter(Boolean)).toHaveLength(1);
  const entry = results.find((result) => result !== null);
  if (!entry) {
    throw new Error("The first entry was not committed");
  }
  const other = await repo.create({ ...input, workspaceId: second.id, note: "Other tenant" });
  expect(other).not.toBeNull();
  expect(await repo.find({ workspaceId: second.id, entryId: entry.id })).toBeNull();
  const updates = await Promise.all([
    repo.update({ workspaceId: first.id, entryId: entry.id, expectedRevision: 1, note: "A", now }),
    repo.update({ workspaceId: first.id, entryId: entry.id, expectedRevision: 1, note: "B", now }),
  ]);
  expect(updates.filter(Boolean)).toHaveLength(1);
  expect((await repo.find({ workspaceId: first.id, entryId: entry.id }))?.revision).toBe(2);
  expect(await repo.delete({ workspaceId: first.id, entryId: entry.id, expectedRevision: 1 })).toBe(false);
  expect(await repo.delete({ workspaceId: second.id, entryId: entry.id, expectedRevision: 2 })).toBe(false);
  expect(await repo.delete({ workspaceId: first.id, entryId: entry.id, expectedRevision: 2 })).toBe(true);
  expect((await repo.list({ workspaceId: second.id, limit: 50 })).entries).toEqual([other]);
  expect(await db.query.teamTable.findFirst({ where: { id: first.id } })).toBeDefined();
});

test("application references preserve notes when an author is removed and only cascade their own workspace rows", async () => {
  const { db, repo, actor, first, second } = await fixture();
  const input = { reference, note: "Keep notes", actorId: actor.id, now: new Date() };
  const entry = await repo.create({ ...input, workspaceId: first.id });
  await repo.create({ ...input, workspaceId: second.id });
  if (!entry) {
    throw new Error("Entry required");
  }
  await db.delete(userTable).where(eq(userTable.id, actor.id));
  expect(await repo.find({ workspaceId: first.id, entryId: entry.id })).toMatchObject({ note: input.note, createdByUserId: null });
  await db.delete(teamTable).where(eq(teamTable.id, first.id));
  expect((await repo.list({ workspaceId: first.id, limit: 50 })).entries).toEqual([]);
  expect((await repo.list({ workspaceId: second.id, limit: 50 })).entries).toHaveLength(1);
});

test("keyset pages preserve complete application rows across the bounded read", async () => {
  const { repo, actor, first } = await fixture();
  for (const recordId of ["one", "two", "three"]) {
    await repo.create({ workspaceId: first.id, reference: { ...reference, source: { ...reference.source, recordId } }, note: recordId, actorId: actor.id, now: new Date() });
  }
  const page = await repo.list({ workspaceId: first.id, limit: 2 });
  expect(page.entries).toHaveLength(2);
  expect(page.nextCursor).toBe(page.entries[1].id);
  const next = await repo.list({ workspaceId: first.id, limit: 2, cursor: page.nextCursor ?? undefined });
  expect(next.entries).toHaveLength(1);
  expect(next.nextCursor).toBeNull();
  expect(new Set([...page.entries, ...next.entries].map((entry) => entry.id)).size).toBe(3);
});

test("retired locale identities keep their exact persisted spelling and remain subject to uniqueness, tenant scope and CAS", async () => {
  const { repo, actor, first, second } = await fixture();
  const historicalReference = { ...reference, contentLocale: "retired-Latn" };
  const input = { workspaceId: first.id, reference: historicalReference, note: "Historical note", actorId: actor.id, now: new Date() };
  const entry = await repo.create(input);
  if (!entry) {
    throw new Error("Historical fixture must be persisted");
  }
  expect(entry.reference).toEqual(historicalReference);
  expect(await repo.create(input)).toBeNull();
  expect(await repo.findReference({ workspaceId: first.id, reference: historicalReference })).toEqual(entry);
  expect(await repo.findReference({ workspaceId: first.id, reference: { ...historicalReference, contentLocale: historicalReference.contentLocale.toLowerCase() } })).toBeNull();
  expect(await repo.findReference({ workspaceId: second.id, reference: historicalReference })).toBeNull();
  const updated = await repo.update({ workspaceId: first.id, entryId: entry.id, expectedRevision: 1, note: "Edited historical note", now: new Date() });
  expect(updated).toMatchObject({ reference: historicalReference, revision: 2, note: "Edited historical note" });
  expect(await repo.update({ workspaceId: first.id, entryId: entry.id, expectedRevision: 1, note: "Stale", now: new Date() })).toBeNull();
  expect(await repo.delete({ workspaceId: second.id, entryId: entry.id, expectedRevision: 2 })).toBe(false);
  expect(await repo.delete({ workspaceId: first.id, entryId: entry.id, expectedRevision: 2 })).toBe(true);
});

async function fixture() {
  const db = getDB();
  const [actor] = await db.insert(userTable).values({ email: `${crypto.randomUUID()}@example.test`, emailVerified: true }).returning();
  const [first, second] = await db.insert(teamTable).values([
    { name: "First library", slug: `first-${crypto.randomUUID()}` },
    { name: "Second library", slug: `second-${crypto.randomUUID()}` },
  ]).returning();
  return { db, repo: createLibraryRepo({ db }), actor, first, second };
}
