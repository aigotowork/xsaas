import "server-only";
import type { CmsAdministration, CmsPublishingService } from "./contracts";
import type { CmsAdminRepo } from "@xsaas/saas-server/modules/cms/repository/index.ts";
export function createCmsAdministration({ store, publishing, assertCmsEnabled }: {
  store: CmsAdminRepo;
  publishing: Pick<CmsPublishingService, "publishCmsEntryNow">;
  assertCmsEnabled(): void;
}): CmsAdministration {
  return {
    async listAdminCmsEntries(input) {
      assertCmsEnabled();
      const { entries, totalCount } = await store.readEntryPage(input);
      return { entries, totalCount, page: input.page, pageSize: input.pageSize, totalPages: Math.ceil(totalCount / input.pageSize) };
    },
    publishCmsEntryNow: publishing.publishCmsEntryNow,
  };
}
