/** @aiPurpose Bind workspace browser operations while preserving native domain and browser effects. */
import "server-only";
import type { CmsService } from "@xsaas/saas-server/modules/cms/index.ts";
import { implement } from "@orpc/server";
import { cmsContract } from "@xsaas/saas-server/contracts/browser/cms.ts";
import { operationMiddleware, type OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";
import { assertCmsEnabled } from "@xsaas/saas-server/modules/cms/index.ts";
import { getCmsNavigationNodeByEntrySlug, type CmsNavigationTreeNode } from "@xsaas/saas-server/modules/cms/navigation/index.ts";
import { getCmsCollectionNavigationKey } from "@xsaas/saas-server/modules/cms/navigation/cms-navigation-config.ts";

import { CMS_STATUS_FILTER_ALL } from "@xsaas/saas-server/modules/cms/model/index.ts";
import { localizedPathname } from "@xsaas/i18n/localized-pathname.ts";

const implementation = implement({ getCmsCollectionContext: cmsContract.getCmsCollectionContext, getCmsEntryEditor: cmsContract.getCmsEntryEditor }).$context<{ operation: OperationContext; cms: CmsService; }>().use(operationMiddleware);

async function getNavigationNodes({ collection, cms }: { collection: Parameters<typeof getCmsCollectionNavigationKey>[0]; cms: CmsService }) {
  const navigationKey = getCmsCollectionNavigationKey(collection);
  return navigationKey
    ? (await cms.navigation.getFreshCmsNavigationTree({ navigationKey, status: CMS_STATUS_FILTER_ALL })).nodes
    : [];
}

function collectNavigationEntrySlugs(nodes: CmsNavigationTreeNode[]): string[] {
  return nodes.flatMap((node) => [
    ...(node.entry?.slug ? [node.entry.slug] : []),
    ...collectNavigationEntrySlugs(node.children),
  ]);
}

/** @aiPurpose Share the workspace implementation with generated browser Actions. @aiUsage Supply the common trusted operation context. */
export const cmsWorkspaceRouter = implementation.router({
  getCmsCollectionContext: implementation.getCmsCollectionContext.handler(async ({ input, context }) => {
    assertCmsEnabled();
    const nodes = await getNavigationNodes({ collection: input.collection, cms: context.cms });
    return { navigationEntrySlugs: collectNavigationEntrySlugs(nodes) };
  }),
  getCmsEntryEditor: implementation.getCmsEntryEditor.handler(async ({ input, context }) => {
    assertCmsEnabled();
    const entry = await context.cms.entries.getCmsEntryById({ id: input.id, includeRelations: { tags: true } });
    if (!entry || entry.collection !== input.collection) {
      return null;
    }
    const [siblings, nodes] = await Promise.all([
      context.cms.entries.getEntryLocaleSiblings({ collectionSlug: input.collection, slug: entry.slug }),
      getNavigationNodes({ collection: input.collection, cms: context.cms }),
    ]);
    const node = getCmsNavigationNodeByEntrySlug({ slug: entry.slug, nodes });
    return {
      entry,
      siblings,
      navigationPublicUrl: node?.resolvedPath
        ? localizedPathname({ pathname: node.resolvedPath, locale: entry.locale })
        : null,
    };
  }),
});
