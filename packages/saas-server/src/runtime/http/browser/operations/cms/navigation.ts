/** @aiPurpose Bind navigation browser operations while preserving native domain and browser effects. */
import "server-only";
import type { CmsService } from "@xsaas/saas-server/modules/cms/index.ts";
import { implement } from "@orpc/server";
import { cmsContract } from "@xsaas/saas-server/contracts/browser/cms.ts";
import { operationMiddleware, type OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";
import { assertCmsEnabled } from "@xsaas/saas-server/modules/cms/index.ts";
import { buildCustomIconKey, parseUploadedSvgIcon } from "@xsaas/saas-server/modules/cms/icons/cms-icon-rules.ts";
import { withCmsCachePurgeReport } from "@xsaas/saas-server/modules/cms/cache/cms-cache-purge-report.ts";

import { ENABLED_LOCALES, type Locale } from "@xsaas/app/config/i18n/config.ts";

const implementation = implement({ saveCmsNavigationTree: cmsContract.saveCmsNavigationTree, translateNavTitle: cmsContract.translateNavTitle, searchCmsIcons: cmsContract.searchCmsIcons, parseCmsCustomIcon: cmsContract.parseCmsCustomIcon }).$context<{ operation: OperationContext; cms: CmsService; }>().use(operationMiddleware);

/** @aiPurpose Share the navigation implementation with generated browser Actions. @aiUsage Supply the common trusted operation context. */
export const cmsNavigationRouter = implementation.router({
  saveCmsNavigationTree: implementation.saveCmsNavigationTree.handler(({ input, context }) => withCmsCachePurgeReport(async () => {
    assertCmsEnabled();

    return context.cms.navigation.saveCmsNavigationTree({
      navigationKey: input.navigationKey,
      items: input.items,
    });
  })),
  translateNavTitle: implementation.translateNavTitle.handler(async ({ input, context }) => {
    assertCmsEnabled();

    const targetLocales = ENABLED_LOCALES.filter((locale) => locale !== input.sourceLocale);

    // Each target locale is an independent AI round-trip, so translate them
    // concurrently. targetLocales is bounded by the enabled-locale count.
    const results = await Promise.all(
      targetLocales.map(async (targetLocale) => ({
        targetLocale,
        result: await context.cms.translation.translateText({
          text: input.title,
          sourceLocale: input.sourceLocale,
          targetLocale,
        }),
      }))
    );

    const translations: Partial<Record<Locale, string>> = {};
    let aiTranslated = false;
    for (const { targetLocale, result } of results) {
      translations[targetLocale] = result.text;
      if (result.translated) {
        aiTranslated = true;
      }
    }

    return { translations, aiTranslated };
  }),
  searchCmsIcons: implementation.searchCmsIcons.handler(async ({ input, context }) => {
    assertCmsEnabled();

    const groups = await context.cms.icons.searchIcons({ query: input.query });

    return { groups };
  }),
  parseCmsCustomIcon: implementation.parseCmsCustomIcon.handler(async ({ input }) => {
    assertCmsEnabled();

    const icon = parseUploadedSvgIcon(input.svg);

    // `svg` is the trimmed document this action parsed, not the file the browser read, so the
    // save re-parses the same bytes and cannot reach a different body than the preview showed.
    return {
      key: buildCustomIconKey({ label: input.label, markup: icon.markup }),
      icon,
      svg: input.svg,
    };
  }),
});
