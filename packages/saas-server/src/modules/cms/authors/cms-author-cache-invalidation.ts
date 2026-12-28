import type { CmsEntryRef } from "@xsaas/saas-server/modules/cms/model/index.ts";
import type { CmsCacheRepo } from "@xsaas/saas-server/modules/cms/repository/index.ts";
import "server-only";

import { getBlogAuthorPagePath, getBlogListPagePaths } from "@xsaas/saas-server/modules/content/blog-routing.ts";
import { hasCmsAuthorFieldChange } from "@xsaas/saas-server/modules/cms/authors/cms-author-fields.ts";
import { type CmsAuthorFields } from "@xsaas/saas-server/modules/cms/model/index.ts";

import type { CmsAuthorService, CmsCacheService } from "../contracts";
export function createCmsAuthorService({ store, cache: { invalidateCmsEntries } }: { store: Pick<CmsCacheRepo, "getCmsEntryRefsRenderingAuthor">; cache: Pick<CmsCacheService, "invalidateCmsEntries"> }): CmsAuthorService {
  /**
   * Purges the public CMS pages that render this user as an author, after a user write commits.
   * It never throws, so a cache fault cannot fail the committed write. Every user writer calls it.
   */
  async function invalidateCmsAuthorAfterUserWrite({
    userId,
    before,
    after,
  }: {
    userId: string;
    before: CmsAuthorFields;
    after: CmsAuthorFields;
  }): Promise<void> {
    if (!hasCmsAuthorFieldChange({ before, after })) {
      return;
    }

    try {
      const entries = await getCmsEntryRefsRenderingAuthor({ userId });

      // A user with no published entry has no author page and is on no public CMS page.
      if (entries.length === 0) {
        return;
      }

      // The listing subtree of each entry holds `/blog/authors/...`, and the collection tag drops the
      // author list, the author pages, and the author OG cards. A rename moves the author page, and
      // the purge reads only the new one from D1, so the old one is named here.
      await invalidateCmsEntries({
        entries,
        knownPagePathnames: getBlogListPagePaths({
          pathname: getBlogAuthorPagePath({ id: userId, ...before }),
          postCount: entries.length,
        }),
      });
    } catch (error) {
      console.error("invalidateCmsAuthorAfterUserWrite: the author cache purge failed", error);
    }
  }

  /**
   * The entries whose public pages render this user as their author. Only a published entry is
   * public: a scheduled publish runs its own purge when it goes live.
   */
  async function getCmsEntryRefsRenderingAuthor({
    userId,
  }: {
    userId: string;
  }): Promise<CmsEntryRef[]> {
    return store.getCmsEntryRefsRenderingAuthor({ userId });
  }

  return { invalidateCmsAuthorAfterUserWrite, getCmsEntryRefsRenderingAuthor };
}
