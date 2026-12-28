import { afterEach, describe, expect, test, vi } from "vitest";

import { DEFAULT_LOCALE, LOCALES, type Locale } from "@xsaas/app/config/i18n/config.ts";

const {
  getDBMock,
  setCacheScopeMock,
} = vi.hoisted(() => ({
  getDBMock: vi.fn(),
  setCacheScopeMock: vi.fn(),
}));

vi.mock("server-only", () => ({}));

vi.mock("@xsaas/saas-cloudflare/runtime/cache.ts", () => ({
  CACHE_TAGS: {
    cmsSearchCollection: (collectionSlug: string) => `cms-search-${collectionSlug}`,
  },
  setCacheScope: setCacheScopeMock,
}));

const { createCmsSearchService } = await import("./cms-search");
import { createCmsSearchRepo } from "@xsaas/saas-server/modules/cms/repository/index.ts";
import type { CmsSearchService } from "./contracts";
import { getCmsSearchCollectionConfig } from "./selectors";
function createSearchService(d1: Parameters<typeof createCmsSearchRepo>[0]["d1"]): CmsSearchService {
  const store = createCmsSearchRepo({ db: getDBMock, d1 });
  return createCmsSearchService({ store, readResults: (query) => { setCacheScopeMock({ tags: [`cms-search-${query.collectionSlug}`], ttl: "6 hours" }); return store.query({ ...query, navigationKey: getCmsSearchCollectionConfig(query.collectionSlug).navigationKey }); } });
}
const NON_DEFAULT_LOCALE = LOCALES.find((locale) => locale !== DEFAULT_LOCALE) as Locale;

const CMS_SEARCH_ROW = {
  entryId: "cms_ent_docs002",
  title: "Authentication Setup",
  slug: "authentication-setup",
  seoDescription: "Configure Lucia auth.",
  resolvedPath: "/docs/getting-started/authentication",
  snippet: "Authentication Setup",
};

describe("CMS search", () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  test("returns no results for empty search terms without opening a cache scope", async () => {
    const { d1 } = mockSearchDatabase();
    await expect(createSearchService(d1).searchCmsDocs({ query: "!!!", limit: 8, locale: DEFAULT_LOCALE })).resolves.toEqual([]);

    expect(setCacheScopeMock).not.toHaveBeenCalled();
    expect(d1.prepare).not.toHaveBeenCalled();
    expect(d1.batch).not.toHaveBeenCalled();
  });

  function mockSearchDatabase() {
    const statements: Array<{ sql: string; binds: unknown[] }> = [];
    async function unexpectedOperation(): Promise<never> {
      throw new Error("Search must only bind and read named rows without writing");
    }
    const d1 = {
      batch: vi.fn(unexpectedOperation),
      prepare: vi.fn<D1Database["prepare"]>((sql) => {
        const statement: D1PreparedStatement = {
          bind: vi.fn((...binds: unknown[]) => {
            statements.push({ sql, binds });
            return statement;
          }),
          first: vi.fn(unexpectedOperation),
          all: vi.fn().mockResolvedValue({
            success: true,
            results: [CMS_SEARCH_ROW],
            meta: { changes: 0, duration: 0, size_after: 0, rows_read: 1, rows_written: 0, last_row_id: 0, changed_db: false },
          } satisfies D1Result<typeof CMS_SEARCH_ROW>),
          run: vi.fn(unexpectedOperation),
          raw: vi.fn(unexpectedOperation),
        };
        return statement;
      }),
    };

    return { d1, statements };
  }

  test("searches the existing index without rebuilding or writing", async () => {
    const { d1, statements } = mockSearchDatabase();

    getDBMock.mockReturnValue({
      query: {
        cmsEntryTable: {
          findMany: vi.fn().mockResolvedValue([
            {
              id: "cms_ent_docs002",
              collection: "docs",
              slug: "authentication-setup",
              title: "Authentication Setup",
              seoDescription: "Configure Lucia auth.",
              content: {
                type: "doc",
                content: [
                  {
                    type: "paragraph",
                    content: [{ type: "text", text: "Configure auth providers." }],
                  },
                ],
              },
            },
          ]),
        },
      },
    });
    await expect(createSearchService(d1).searchCmsDocs({
      query: "authentication",
      limit: 3,
      locale: NON_DEFAULT_LOCALE,
    })).resolves.toContainEqual(CMS_SEARCH_ROW);

    expect(setCacheScopeMock).toHaveBeenCalledWith({
      tags: ["cms-search-docs"],
      ttl: "6 hours",
    });
    expect(d1.batch).not.toHaveBeenCalled();
    expect(getDBMock).not.toHaveBeenCalled();
    expect(statements).toHaveLength(1);
    expect(statements[0]?.sql).toMatch(/^SELECT/);

    // The search query filters by the requested locale and resolves the path via
    // the default-locale anchor (bound first for the anchor join).
    const searchStatement = statements.find((statement) =>
      statement.sql.includes("cms_entry_search MATCH ?")
    );
    expect(searchStatement?.sql).toContain("AND entry.locale = ?");
    expect(searchStatement?.binds).toEqual([
      DEFAULT_LOCALE,
      "docs",
      "authentication*",
      "docs",
      NON_DEFAULT_LOCALE,
      "published",
      3,
    ]);
  });

});
