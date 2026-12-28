/** @aiPurpose Preserve authorized notes and revision commands when current public metadata cannot be resolved. */
import "server-only";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { candidateRefKey, isPublicRouteOwner } from "@xsaas/saas-server/modules/seo/identity/index.ts";
import { ENABLED_LOCALES, type Locale } from "../../config/i18n/config.ts";
import type { ContentCollectionResult } from "@xsaas/saas-server/modules/content/contracts.ts";
import { LIBRARY_ARTICLE_MAX_COUNT, LIBRARY_PAGE_MAX_SIZE, libraryCreateSchema, libraryDeleteSchema, libraryEntryKeySchema, libraryListSchema, libraryReferenceLookupSchema, libraryUpdateSchema, libraryWorkspaceSchema, type LibraryChoices, type LibraryEntry, type LibraryEntryKey, type LibraryItem } from "../../contracts/workspace-library.ts";
import type { LibraryAdministration, LibraryAdministrationDependencies, LibraryDependencies, WorkspaceLibrary, WorkspaceLibraryDependencies } from "./contracts.ts";

const enabledLocales = new Set(ENABLED_LOCALES);

/** @aiPurpose Coordinate saved entries with current Team visibility and public Content.
 * @aiUsage Inject live actor/Team capabilities and the application's owned repository.
 */
export function createWorkspaceLibrary({ teams, requireActor, ...dependencies }: WorkspaceLibraryDependencies): WorkspaceLibrary {
  const operations = createLibraryReadsAndWrites(dependencies);
  async function authorize(workspaceId: string) {
    const actor = await requireActor();
    await teams.getTeamForCaller(workspaceId);
    return actor;
  }
  return {
    async list(input) {
      const parsed = libraryListSchema.parse(input);
      await authorize(parsed.workspaceId);
      return operations.list(parsed);
    },
    async get(input) {
      const parsed = libraryEntryKeySchema.parse(input);
      await authorize(parsed.workspaceId);
      return operations.get(parsed);
    },
    async choices(input) {
      const parsed = libraryWorkspaceSchema.parse(input);
      await authorize(parsed.workspaceId);
      return { articles: await readArticles(dependencies) };
    },
    async findSavedReference(input) {
      const parsed = libraryReferenceLookupSchema.parse(input);
      await authorize(parsed.workspaceId);
      const entry = await dependencies.repo.findReference(parsed);
      return entry ? (await projectEntries({ entries: [entry], content: dependencies.content }))[0] : null;
    },
    async create(input) {
      const parsed = libraryCreateSchema.parse(input);
      const actor = await authorize(parsed.workspaceId);
      const articles = await readArticles(dependencies);
      if (!articles.some((article) => candidateRefKey(article.reference) === candidateRefKey(parsed.reference))) {
        throw new ActionError("NOT_FOUND", { key: "Client.Example.referenceUnavailable" });
      }
      const entry = await dependencies.repo.create({ ...parsed, actorId: actor.userId, now: dependencies.now() });
      if (!entry) {
        throw new ActionError("CONFLICT", { key: "Client.Example.duplicateEntry" });
      }
      return entry;
    },
    async update(input) {
      const parsed = libraryUpdateSchema.parse(input);
      await authorize(parsed.workspaceId);
      return operations.update(parsed);
    },
    async delete(input) {
      const parsed = libraryDeleteSchema.parse(input);
      await authorize(parsed.workspaceId);
      return operations.delete(parsed);
    },
  };
}

/** @aiPurpose Manage durable entries under independent live staff authority.
 * @aiUsage Supply a fresh staff check for every invocation; membership is not a staff grant.
 */
export function createLibraryAdministration({ requireAdmin, ...dependencies }: LibraryAdministrationDependencies): LibraryAdministration {
  const operations = createLibraryReadsAndWrites(dependencies);
  return {
    async list(input) {
      const parsed = libraryListSchema.parse(input);
      await requireAdmin();
      return operations.list(parsed);
    },
    async get(input) {
      const parsed = libraryEntryKeySchema.parse(input);
      await requireAdmin();
      return operations.get(parsed);
    },
    async update(input) {
      const parsed = libraryUpdateSchema.parse(input);
      await requireAdmin();
      return operations.update(parsed);
    },
    async delete(input) {
      const parsed = libraryDeleteSchema.parse(input);
      await requireAdmin();
      return operations.delete(parsed);
    },
  };
}

function createLibraryReadsAndWrites(dependencies: LibraryDependencies): LibraryAdministration {
  const { repo, now } = dependencies;
  return {
    async list(input) {
      const page = await repo.list({ ...input, limit: input.limit ?? LIBRARY_PAGE_MAX_SIZE });
      return { items: await projectEntries({ entries: page.entries, content: dependencies.content }), nextCursor: page.nextCursor };
    },
    async get(input) {
      const entry = await requireEntry({ repo, input });
      return (await projectEntries({ entries: [entry], content: dependencies.content }))[0];
    },
    async update(input) {
      const entry = await repo.update({ ...input, now: now() });
      if (!entry) {
        await requireEntry({ repo, input });
        throw new ActionError("CONFLICT", { key: "Client.Example.revisionConflict" });
      }
      return entry;
    },
    async delete(input) {
      if (!await repo.delete(input)) {
        await requireEntry({ repo, input });
        throw new ActionError("CONFLICT", { key: "Client.Example.revisionConflict" });
      }
      return { deleted: true, entryId: input.entryId };
    },
  };
}

async function requireEntry({ repo, input }: { repo: LibraryDependencies["repo"]; input: LibraryEntryKey }): Promise<LibraryEntry> {
  const entry = await repo.find(input);
  if (!entry) {
    throw new ActionError("NOT_FOUND", { key: "Client.Example.entryNotFound" });
  }
  return entry;
}

async function readArticles({ content }: Pick<LibraryDependencies, "content">): Promise<LibraryChoices["articles"]> {
  // Enabled locales are an application-bounded set; each source/locale is read once per use case.
  const collections = await Promise.all(ENABLED_LOCALES.map((locale) => content.listCollection({ collection: "docs", locale, audience: "public" })));
  const articles: LibraryChoices["articles"] = [];
  for (const collection of collections) {
    if (collection.kind === "failure") {
      throw new ActionError("SERVICE_UNAVAILABLE", { key: "Client.Example.contentUnavailable" });
    }
    if (collection.kind === "disabled") {
      continue;
    }
    articles.push(...selectPublicArticles(collection));
  }
  if (articles.length > LIBRARY_ARTICLE_MAX_COUNT) {
    throw new ActionError("SERVICE_UNAVAILABLE", { key: "Client.Example.contentUnavailable" });
  }
  return articles;
}

function selectPublicArticles(collection: Extract<ContentCollectionResult, { kind: "ready" }>): LibraryChoices["articles"] {
  const articles: LibraryChoices["articles"] = [];
  for (const { facts } of collection.items) {
    if (facts.kind !== "docs-article" || !isPublicRouteOwner({ page: facts, sourceEnabled: true, enabledLocales })) {
      continue;
    }
    // The native predicate owns publication policy; this branch narrows the route union.
    if (facts.route.state === "served") {
      articles.push({ reference: facts.candidate, title: facts.title, pathname: facts.route.key.pathname });
    }
  }
  return articles;
}

async function projectEntries({ entries, content }: { entries: LibraryEntry[]; content: LibraryDependencies["content"] }): Promise<LibraryItem[]> {
  // Historic locales are identities, not current Content inputs. Only active, needed locales are read.
  const locales = ENABLED_LOCALES.filter((locale) => entries.some((entry) => entry.reference.contentLocale === locale));
  const resolutions = await Promise.all(locales.map(async (locale) => {
    let collection: ContentCollectionResult;
    try {
      collection = await content.listCollection({ collection: "docs", locale, audience: "public" });
    } catch (error) {
      if (error instanceof ActionError) {
        throw error;
      }
      return { locale, articles: null };
    }
    if (collection.kind === "failure") {
      return { locale, articles: null };
    }
    const articles = collection.kind === "ready" ? selectPublicArticles(collection) : [];
    return { locale, articles: new Map(articles.map((article) => [candidateRefKey(article.reference), article])) };
  }));
  const byLocale = new Map(resolutions.map((resolution) => [resolution.locale, resolution.articles]));
  return entries.map((entry) => ({ ...entry, content: projectContent({ entry, byLocale }) }));
}

function projectContent({ entry, byLocale }: {
  entry: LibraryEntry;
  byLocale: ReadonlyMap<Locale, ReadonlyMap<string, LibraryChoices["articles"][number]> | null>;
}): LibraryItem["content"] {
  const locale = ENABLED_LOCALES.find((candidate) => candidate === entry.reference.contentLocale);
  if (!locale) {
    return { state: "unavailable" };
  }
  const articles = byLocale.get(locale);
  if (!articles) {
    return { state: "unresolved" };
  }
  const article = articles.get(candidateRefKey({ ...entry.reference, contentLocale: locale }));
  return article ? { state: "available", title: article.title, pathname: article.pathname } : { state: "unavailable" };
}
