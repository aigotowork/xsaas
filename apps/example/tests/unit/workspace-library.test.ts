/** @aiPurpose Check Library identity, authority and metadata failure semantics against native contracts. */
import { expect, test, vi } from "vitest";
import manifest from "virtual:content-manifest";
import type { TeamSummary } from "@xsaas/saas-server/modules/teams/model/index.ts";
import type { ContentCollectionResult, ContentSummary } from "@xsaas/saas-server/modules/content/contracts.ts";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { createExampleContent } from "@xsaas/app/server/content.ts";
import { createWorkspaceLibrary, createLibraryAdministration, type LibraryRepo } from "@xsaas/app/server/library/index.ts";
import { LIBRARY_ARTICLE_MAX_COUNT, LIBRARY_NOTE_MAX_LENGTH, libraryCreateSchema, libraryReferenceLookupSchema, workspaceLibraryContract, adminLibraryContract, type LibraryEntry, type LibraryItem } from "@xsaas/app/contracts/workspace-library.ts";
import { ENABLED_LOCALES } from "@xsaas/app/config/i18n/config.ts";
import { ID_MAX_LENGTH } from "@xsaas/app/config/constants.ts";

vi.mock("server-only", () => ({}));

test("a guest's live Team capability authorizes creation using real published Content identity", async () => {
  const fixture = await libraryFixture();
  const result = await fixture.library.create({ workspaceId: "workspace-a", reference: fixture.reference, note: "Saved by a guest" });
  expect(fixture.getTeamForCaller).toHaveBeenCalledExactlyOnceWith("workspace-a");
  expect(fixture.repo.create).toHaveBeenCalledExactlyOnceWith({ workspaceId: "workspace-a", reference: fixture.entry.reference, note: "Saved by a guest", actorId: "actor", now: fixture.now });
  expect(result).toEqual(fixture.entry);
  expect(manifest.entries.some((entry) => entry.id === "unpublished")).toBe(false);
});

test("cross-workspace refusal happens before application or content reads", async () => {
  const fixture = await libraryFixture();
  const listCollection = vi.fn(fixture.dependencies.content.listCollection);
  const library = createWorkspaceLibrary({ ...fixture.dependencies, content: { listCollection } });
  fixture.getTeamForCaller.mockRejectedValue(new ActionError("NOT_FOUND", "No visible workspace"));
  const key = { workspaceId: "workspace-b", entryId: fixture.entry.id };
  await expect(library.get(key)).rejects.toMatchObject({ code: "NOT_FOUND" });
  await expect(library.list({ workspaceId: key.workspaceId })).rejects.toMatchObject({ code: "NOT_FOUND" });
  await expect(library.choices({ workspaceId: key.workspaceId })).rejects.toMatchObject({ code: "NOT_FOUND" });
  await expect(library.findSavedReference({ workspaceId: key.workspaceId, reference: fixture.reference })).rejects.toMatchObject({ code: "NOT_FOUND" });
  await expect(library.create({ workspaceId: key.workspaceId, reference: fixture.reference, note: "Refused" })).rejects.toMatchObject({ code: "NOT_FOUND" });
  await expect(library.update({ ...key, expectedRevision: 1, note: "Refused" })).rejects.toMatchObject({ code: "NOT_FOUND" });
  await expect(library.delete({ ...key, expectedRevision: 1 })).rejects.toMatchObject({ code: "NOT_FOUND" });
  expect(fixture.repo.find).not.toHaveBeenCalled();
  expect(fixture.repo.list).not.toHaveBeenCalled();
  expect(fixture.repo.findReference).not.toHaveBeenCalled();
  expect(fixture.repo.create).not.toHaveBeenCalled();
  expect(fixture.repo.update).not.toHaveBeenCalled();
  expect(fixture.repo.delete).not.toHaveBeenCalled();
  expect(listCollection).not.toHaveBeenCalled();
});

test("uncertain creation recovery reads only the authorized unique reference without a write", async () => {
  const fixture = await libraryFixture();
  const result = await fixture.library.findSavedReference({ workspaceId: fixture.entry.workspaceId, reference: fixture.entry.reference });
  expect(result).toMatchObject({ id: fixture.entry.id, note: fixture.entry.note, revision: fixture.entry.revision });
  expect(fixture.repo.findReference).toHaveBeenCalledExactlyOnceWith({ workspaceId: fixture.entry.workspaceId, reference: fixture.entry.reference });
  expect(fixture.repo.create).not.toHaveBeenCalled();
  expect(fixture.repo.update).not.toHaveBeenCalled();
  expect(fixture.repo.delete).not.toHaveBeenCalled();
  fixture.getTeamForCaller.mockRejectedValue(new ActionError("NOT_FOUND", "Membership removed"));
  await expect(fixture.library.findSavedReference({ workspaceId: fixture.entry.workspaceId, reference: fixture.entry.reference })).rejects.toMatchObject({ code: "NOT_FOUND" });
  expect(fixture.repo.findReference).toHaveBeenCalledTimes(1);
});

test("content removal retains notes and exposes no draft facts", async () => {
  const fixture = await libraryFixture();
  const library = createWorkspaceLibrary({ ...fixture.dependencies, content: { listCollection: async () => ({ kind: "ready", items: [], sources: [] }) } });
  const result = await library.get({ workspaceId: fixture.entry.workspaceId, entryId: fixture.entry.id });
  expect(result).toEqual({ ...fixture.entry, content: { state: "unavailable" } });
  expect(fixture.repo.delete).not.toHaveBeenCalled();
  await expect(library.create({ workspaceId: fixture.entry.workspaceId, reference: fixture.reference, note: "New" })).rejects.toMatchObject({ code: "NOT_FOUND" });
  expect(fixture.repo.create).not.toHaveBeenCalled();
});

test("source failure is distinct from removed content and cannot commit a new entry", async () => {
  const fixture = await libraryFixture();
  const failure: ContentCollectionResult = { kind: "failure", source: { sourceId: "guides", state: "failed", failureCode: "unavailable" } };
  const library = createWorkspaceLibrary({ ...fixture.dependencies, content: { listCollection: async () => failure } });
  expect(await library.list({ workspaceId: fixture.entry.workspaceId })).toEqual({ items: [{ ...fixture.entry, content: { state: "unresolved" } }], nextCursor: null });
  expect(await library.get({ workspaceId: fixture.entry.workspaceId, entryId: fixture.entry.id })).toEqual({ ...fixture.entry, content: { state: "unresolved" } });
  expect(await library.findSavedReference({ workspaceId: fixture.entry.workspaceId, reference: fixture.entry.reference })).toEqual({ ...fixture.entry, content: { state: "unresolved" } });
  await expect(library.choices({ workspaceId: fixture.entry.workspaceId })).rejects.toMatchObject({ code: "SERVICE_UNAVAILABLE" });
  await expect(library.create({ workspaceId: fixture.entry.workspaceId, reference: fixture.reference, note: "New" })).rejects.toMatchObject({ code: "SERVICE_UNAVAILABLE" });
  expect(await library.update({ workspaceId: fixture.entry.workspaceId, entryId: fixture.entry.id, expectedRevision: 1, note: "Edited during outage" })).toEqual(fixture.entry);
  expect(await library.delete({ workspaceId: fixture.entry.workspaceId, entryId: fixture.entry.id, expectedRevision: 1 })).toEqual({ deleted: true, entryId: fixture.entry.id });
  expect(fixture.repo.create).not.toHaveBeenCalled();
});

test("a rejected metadata read leaves durable facts readable without swallowing Content authority failures", async () => {
  const fixture = await libraryFixture();
  const listCollection = vi.fn(fixture.dependencies.content.listCollection).mockRejectedValue(new Error("Source disconnected"));
  const library = createWorkspaceLibrary({ ...fixture.dependencies, content: { listCollection } });
  expect(await library.get({ workspaceId: fixture.entry.workspaceId, entryId: fixture.entry.id })).toEqual({ ...fixture.entry, content: { state: "unresolved" } });
  listCollection.mockRejectedValue(new ActionError("FORBIDDEN", "Source authority refused"));
  await expect(library.get({ workspaceId: fixture.entry.workspaceId, entryId: fixture.entry.id })).rejects.toMatchObject({ code: "FORBIDDEN" });
});

test("selection capacity does not hide a saved article beyond the choice boundary or repeat a locale read", async () => {
  const fixture = await libraryFixture();
  const items = Array.from({ length: LIBRARY_ARTICLE_MAX_COUNT + 1 }, (_, index): ContentSummary => ({
    ...fixture.summary,
    facts: {
      ...fixture.summary.facts,
      translationGroupId: `article-${index}`,
      candidate: { ...fixture.reference, source: { ...fixture.reference.source, recordId: `article-${index}` } },
      route: { state: "served", rendition: "real", contentLocale: fixture.reference.contentLocale, key: { locale: fixture.reference.contentLocale, pathname: `${fixture.pathname}-${index}` } },
    },
  }));
  const saved = { ...fixture.entry, id: "entry-b", reference: items[LIBRARY_ARTICLE_MAX_COUNT].facts.candidate };
  fixture.repo.list.mockResolvedValue({ entries: [fixture.entry, saved], nextCursor: saved.id });
  fixture.repo.find.mockResolvedValue(saved);
  fixture.repo.findReference.mockResolvedValue(saved);
  const listCollection = vi.fn(fixture.dependencies.content.listCollection).mockResolvedValue({ kind: "ready", items: [fixture.summary, ...items], sources: [] });
  const library = createWorkspaceLibrary({ ...fixture.dependencies, content: { listCollection } });
  const page = await library.list({ workspaceId: saved.workspaceId });
  expect(page.items[1]).toEqual({ ...saved, content: { state: "available", title: fixture.summary.facts.title, pathname: `${fixture.pathname}-${LIBRARY_ARTICLE_MAX_COUNT}` } });
  expect(page.nextCursor).toBe(saved.id);
  expect(listCollection).toHaveBeenCalledExactlyOnceWith({ collection: "docs", locale: fixture.reference.contentLocale, audience: "public" });
  expect((await library.get({ workspaceId: saved.workspaceId, entryId: saved.id })).content.state).toBe("available");
  expect((await library.findSavedReference({ workspaceId: saved.workspaceId, reference: saved.reference }))?.content.state).toBe("available");
  await expect(library.choices({ workspaceId: saved.workspaceId })).rejects.toMatchObject({ code: "SERVICE_UNAVAILABLE" });
  await expect(library.create({ workspaceId: saved.workspaceId, reference: fixture.reference, note: "Not admitted" })).rejects.toMatchObject({ code: "SERVICE_UNAVAILABLE" });
  expect(fixture.repo.create).not.toHaveBeenCalled();
});

test("draft facts and disabled sources confirm unavailability without exposing article metadata", async () => {
  const fixture = await libraryFixture();
  const draft: ContentSummary = { ...fixture.summary, facts: { ...fixture.summary.facts, publication: { state: "draft" }, title: "Private draft" } };
  const listCollection = vi.fn(fixture.dependencies.content.listCollection).mockResolvedValue({ kind: "ready", items: [draft], sources: [] });
  const library = createWorkspaceLibrary({ ...fixture.dependencies, content: { listCollection } });
  expect(await library.get({ workspaceId: fixture.entry.workspaceId, entryId: fixture.entry.id })).toEqual({ ...fixture.entry, content: { state: "unavailable" } });
  await expect(library.create({ workspaceId: fixture.entry.workspaceId, reference: fixture.reference, note: "Draft forbidden" })).rejects.toMatchObject({ code: "NOT_FOUND" });
  listCollection.mockResolvedValue({ kind: "disabled" });
  expect(await library.findSavedReference({ workspaceId: fixture.entry.workspaceId, reference: fixture.entry.reference })).toEqual({ ...fixture.entry, content: { state: "unavailable" } });
});

test("retired locale identities round-trip through member and staff outputs, lookup and edits while creation stays strict", async () => {
  const fixture = await libraryFixture();
  const historical = { ...fixture.entry, reference: { ...fixture.entry.reference, contentLocale: "retired-Latn" } };
  expect(ENABLED_LOCALES.some((locale) => locale === historical.reference.contentLocale)).toBe(false);
  fixture.repo.list.mockResolvedValue({ entries: [historical], nextCursor: null });
  fixture.repo.find.mockResolvedValue(historical);
  fixture.repo.findReference.mockResolvedValue(historical);
  fixture.repo.update.mockResolvedValue({ ...historical, revision: 2, note: "Keep history" });
  const listCollection = vi.fn(fixture.dependencies.content.listCollection).mockRejectedValue(new Error("Source disconnected"));
  const dependencies = { ...fixture.dependencies, content: { listCollection } };
  const library = createWorkspaceLibrary(dependencies);
  const administration = createLibraryAdministration({ ...dependencies, requireAdmin: async () => ({ userId: "staff" }) });
  const expected: LibraryItem = { ...historical, content: { state: "unavailable" } };
  const key = { workspaceId: historical.workspaceId, entryId: historical.id };
  const lookup = { workspaceId: historical.workspaceId, reference: historical.reference };
  expect(libraryReferenceLookupSchema.parse(lookup)).toEqual(lookup);
  expect(libraryReferenceLookupSchema.safeParse({ ...lookup, reference: { ...historical.reference, contentLocale: "" } }).success).toBe(false);
  expect(libraryReferenceLookupSchema.safeParse({ ...lookup, reference: { ...historical.reference, contentLocale: "x".repeat(ID_MAX_LENGTH + 1) } }).success).toBe(false);
  expect(libraryCreateSchema.safeParse({ ...lookup, note: "New historical reference" }).success).toBe(false);
  expect(await library.list({ workspaceId: historical.workspaceId })).toEqual({ items: [expected], nextCursor: null });
  expect(await library.get(key)).toEqual(expected);
  expect(await library.findSavedReference(lookup)).toEqual(expected);
  expect(workspaceLibraryContract.getExampleLibraryEntry["~orpc"].outputSchema?.parse(expected)).toEqual(expected);
  expect(adminLibraryContract.adminGetExampleLibraryEntry["~orpc"].outputSchema?.parse(await administration.get(key))).toEqual(expected);
  expect(workspaceLibraryContract.listExampleLibraryEntries["~orpc"].outputSchema?.parse(await library.list({ workspaceId: historical.workspaceId }))).toEqual({ items: [expected], nextCursor: null });
  const updated = await library.update({ ...key, expectedRevision: 1, note: "Keep history" });
  expect(workspaceLibraryContract.updateExampleLibraryEntry["~orpc"].outputSchema?.parse(updated)).toEqual({ ...historical, revision: 2, note: "Keep history" });
  expect(listCollection).not.toHaveBeenCalled();
});

test("repository errors and missing rows remain authoritative and never fall into metadata recovery", async () => {
  const fixture = await libraryFixture();
  const listCollection = vi.fn(fixture.dependencies.content.listCollection);
  const library = createWorkspaceLibrary({ ...fixture.dependencies, content: { listCollection } });
  const failure = new Error("Application store disconnected");
  fixture.repo.list.mockRejectedValue(failure);
  fixture.repo.find.mockRejectedValue(failure);
  fixture.repo.findReference.mockRejectedValue(failure);
  await expect(library.list({ workspaceId: fixture.entry.workspaceId })).rejects.toBe(failure);
  await expect(library.get({ workspaceId: fixture.entry.workspaceId, entryId: fixture.entry.id })).rejects.toBe(failure);
  await expect(library.findSavedReference({ workspaceId: fixture.entry.workspaceId, reference: fixture.entry.reference })).rejects.toBe(failure);
  fixture.repo.list.mockResolvedValue({ entries: [], nextCursor: null });
  fixture.repo.find.mockResolvedValue(null);
  fixture.repo.findReference.mockResolvedValue(null);
  expect(await library.list({ workspaceId: fixture.entry.workspaceId })).toEqual({ items: [], nextCursor: null });
  await expect(library.get({ workspaceId: fixture.entry.workspaceId, entryId: fixture.entry.id })).rejects.toMatchObject({ code: "NOT_FOUND" });
  expect(await library.findSavedReference({ workspaceId: fixture.entry.workspaceId, reference: fixture.entry.reference })).toBeNull();
  expect(listCollection).not.toHaveBeenCalled();
});

test("duplicate and stale commands refuse without a replacement write", async () => {
  const fixture = await libraryFixture();
  fixture.repo.create.mockResolvedValue(null);
  fixture.repo.update.mockResolvedValue(null);
  fixture.repo.delete.mockResolvedValue(false);
  await expect(fixture.library.create({ workspaceId: fixture.entry.workspaceId, reference: fixture.reference, note: "Duplicate" })).rejects.toMatchObject({ code: "CONFLICT", messageKey: "Client.Example.duplicateEntry" });
  await expect(fixture.library.update({ workspaceId: fixture.entry.workspaceId, entryId: fixture.entry.id, expectedRevision: 1, note: "Old edit" })).rejects.toMatchObject({ code: "CONFLICT", messageKey: "Client.Example.revisionConflict" });
  await expect(fixture.library.delete({ workspaceId: fixture.entry.workspaceId, entryId: fixture.entry.id, expectedRevision: 1 })).rejects.toMatchObject({ code: "CONFLICT" });
  expect(fixture.repo.update).toHaveBeenCalledTimes(1);
  expect(fixture.repo.delete).toHaveBeenCalledTimes(1);
});

test("the independent staff capability is required on every use case", async () => {
  const fixture = await libraryFixture();
  const requireAdmin = vi.fn(async () => ({ userId: "staff" }));
  const listCollection = vi.fn(fixture.dependencies.content.listCollection).mockRejectedValue(new Error("Source disconnected"));
  const administration = createLibraryAdministration({ repo: fixture.repo, content: { listCollection }, now: () => fixture.now, requireAdmin });
  expect((await administration.get({ workspaceId: fixture.entry.workspaceId, entryId: fixture.entry.id })).content).toEqual({ state: "unresolved" });
  requireAdmin.mockRejectedValue(new ActionError("FORBIDDEN", "Staff removed"));
  await expect(administration.list({ workspaceId: fixture.entry.workspaceId })).rejects.toMatchObject({ code: "FORBIDDEN" });
  await expect(administration.update({ workspaceId: fixture.entry.workspaceId, entryId: fixture.entry.id, expectedRevision: 1, note: "Forbidden" })).rejects.toMatchObject({ code: "FORBIDDEN" });
  expect(requireAdmin).toHaveBeenCalledTimes(3);
  expect(fixture.getTeamForCaller).not.toHaveBeenCalled();
  expect(fixture.repo.list).not.toHaveBeenCalled();
  expect(fixture.repo.update).not.toHaveBeenCalled();
  expect(listCollection).toHaveBeenCalledTimes(1);
});

test("unbounded notes and client-supplied authors never enter the repository", async () => {
  const fixture = await libraryFixture();
  expect(libraryCreateSchema.safeParse({ workspaceId: fixture.entry.workspaceId, reference: fixture.entry.reference, note: "x".repeat(LIBRARY_NOTE_MAX_LENGTH + 1) }).success).toBe(false);
  const forged = { workspaceId: fixture.entry.workspaceId, reference: fixture.reference, note: "Valid", createdByUserId: "forged" };
  await fixture.library.create(forged);
  expect(fixture.repo.create.mock.calls[0][0].actorId).toBe("actor");
  expect(fixture.repo.create.mock.calls[0][0]).not.toHaveProperty("createdByUserId");
});

async function libraryFixture() {
  const now = new Date("2026-11-09T12:00:00.000Z");
  const content = createExampleContent();
  const collection = await content.listCollection({ collection: "docs", locale: ENABLED_LOCALES[0] });
  if (collection.kind !== "ready" || !collection.items[0]) {
    throw new Error("The real Example publication is required");
  }
  if (collection.items[0].facts.route.state !== "served") {
    throw new Error("A real public route is required");
  }
  const reference = collection.items[0].facts.candidate;
  const entry: LibraryEntry = { id: "entry-a", workspaceId: "workspace-a", reference, note: "Original", createdByUserId: "actor", createdAt: now, updatedAt: now, revision: 1 };
  const repo = {
    list: vi.fn<LibraryRepo["list"]>(async () => ({ entries: [entry], nextCursor: null })),
    find: vi.fn<LibraryRepo["find"]>(async () => entry),
    findReference: vi.fn<LibraryRepo["findReference"]>(async () => entry),
    create: vi.fn<LibraryRepo["create"]>(async () => entry),
    update: vi.fn<LibraryRepo["update"]>(async () => entry),
    delete: vi.fn<LibraryRepo["delete"]>(async () => true),
  };
  const getTeamForCaller = vi.fn(async (workspaceId: string): Promise<TeamSummary> => ({ id: workspaceId, kind: "shared", name: "Library", slug: "library", description: null, avatarUrl: null, role: { id: "guest", name: "guest" } }));
  const dependencies = { repo, content, teams: { getTeamForCaller }, requireActor: async () => ({ userId: "actor" }), now: () => now };
  return { library: createWorkspaceLibrary(dependencies), dependencies, repo, getTeamForCaller, entry, reference, summary: collection.items[0], pathname: collection.items[0].facts.route.key.pathname, now };
}
