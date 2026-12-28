/** @aiPurpose Preserve CMS composition, native submission and localized action names with actual Ant Design controls. */
import { renderToStaticMarkup } from "react-dom/server";
import { createMemoryRouter, RouterProvider } from "react-router";
import { expect, test, vi } from "vitest";
import { cmsConfig } from "@xsaas/app/config/cms-collections.ts";
import { AppIntlProvider } from "@xsaas/i18n/provider.tsx";
import { ENABLED_LOCALES } from "@xsaas/app/config/i18n/config.ts";
import { loadCatalog } from "@xsaas/i18n/message-catalogs.ts";
import { AdminConsoleProvider } from "@xsaas/saas-admin/features/_components/console/console-provider.tsx";
import { CmsNavigationToolbar } from "../../navigation/[siteKey]/_components/cms-navigation-editor-blocks";
import { CmsEntryForm } from "./cms-entry-form";

vi.mock("@xsaas/app/generated/browser/cms.ts", () => ({ createCmsEntryAction: vi.fn(), updateCmsEntryAction: vi.fn(), generateSeoDescriptionAction: vi.fn(), markTranslationReviewedAction: vi.fn(), retranslateTranslationAction: vi.fn(), listCmsTagsAction: vi.fn(), createCmsTagAction: vi.fn(), getCmsMediaByBucketKeyAction: vi.fn(), getCmsEntryVersionCountAction: vi.fn(), revertCmsEntryVersionAction: vi.fn(), getCmsEntryVersionsAction: vi.fn(), deleteCmsEntryVersionAction: vi.fn(), uploadImageAction: vi.fn(), listCmsMediaForPickerAction: vi.fn() }));

vi.mock("@xsaas/saas-client/runtime/action.ts", () => ({
  useAction: () => ({ execute: vi.fn(), executeAsync: vi.fn(), result: {}, isExecuting: false }),
}));
vi.mock("@xsaas/saas-admin/runtime/lazy-component.tsx", () => ({ lazyComponent: () => () => <div data-cms-writing-area="" /> }));
vi.mock("@xsaas/saas-client/runtime/navigation.tsx", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@xsaas/saas-client/runtime/navigation.tsx")>()),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/admin/cms",
}));

test.each(ENABLED_LOCALES)("keeps native submission, writing order and mounted auxiliary fields in %s", async (locale) => {
  const messages = await loadCatalog(locale);
  const collection = Object.keys(cmsConfig.collections)[0];
  const router = createMemoryRouter([{
    path: "/",
    element: <CmsEntryForm collection={collection} mode="create" pageTitle="Entry" pageSubtitle="" returnTo={`/admin/cms/${collection}`} />,
  }]);
  const markup = renderToStaticMarkup(
    <AppIntlProvider locale={locale} messages={messages}>
      <AdminConsoleProvider>
        <RouterProvider router={router} />
      </AdminConsoleProvider>
    </AppIntlProvider>,
  );
  const formId = markup.match(/<form\b[^>]*\bid="([^"]+)"/)?.[1];
  const submitButtons = (markup.match(/<button\b[^>]*>/g) ?? []).filter((button) => button.includes('type="submit"'));

  expect(formId).toBeTruthy();
  expect(submitButtons).toHaveLength(1);
  expect(submitButtons[0]).toContain(`form="${formId}"`);
  expect(markup.indexOf(submitButtons[0])).toBeLessThan(markup.indexOf("<form"));
  expect(markup).toContain(messages.Client.Admin.Cms.saveDraft);
  expect(markup.indexOf('id="entry-title"')).toBeLessThan(markup.indexOf("data-cms-writing-area"));
  expect(markup.indexOf("data-cms-writing-area")).toBeLessThan(markup.indexOf("<aside"));
  expect(markup).toContain('id="entry-slug"');
  expect(markup).toContain('id="entry-seo"');
  expect(markup).toContain('aria-expanded="false"');
});

test.each([
  { state: "unchanged", isDirty: false, isSaving: false },
  { state: "ready", isDirty: true, isSaving: false },
  { state: "saving", isDirty: true, isSaving: true },
])("keeps the Chinese navigation save name exact while $state", async ({ isDirty, isSaving }) => {
  const messages = await loadCatalog("zh");
  const markup = renderToStaticMarkup(
    <AppIntlProvider locale="zh" messages={messages}>
      <AdminConsoleProvider>
        <CmsNavigationToolbar isDirty={isDirty} isSaving={isSaving} isTranslating={false}
          canAddNode unassignedEntryCount={0} nodeOptions={[]} selectedNodeId={null}
          onAddGroup={vi.fn()} onAddPage={vi.fn()} onSave={vi.fn()} onSelect={vi.fn()} />
      </AdminConsoleProvider>
    </AppIntlProvider>,
  );
  const saveName = messages.Client.Admin.CmsTools.Navigation.save;
  const buttons = markup.match(/<button\b[^>]*>/g) ?? [];
  const saveButtons = buttons.filter((button) => button.includes(`aria-label="${saveName}"`));

  expect(saveButtons).toHaveLength(1);
  expect(saveButtons[0].includes('disabled=""')).toBe(!isDirty || isSaving);
});
