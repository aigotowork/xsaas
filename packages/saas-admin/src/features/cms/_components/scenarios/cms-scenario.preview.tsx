/** @aiPurpose Supply the production admin context and an isolated Data Router for CMS stories. */
import { useEffect, useMemo, type ReactNode } from "react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { ThemeProvider } from "next-themes";
import { AdminConsoleProvider } from "../../../_components/console/console-provider";
import { CmsWriteFeedback } from "../zone-purge-warning";

/** @aiPurpose Keep story navigation local while retaining production providers. @aiUsage Wrap CMS stories with their theme global and optional initial URL query. */
export function CmsScenario({ children, dark = false, searchParams = "" }: { children: ReactNode; dark?: boolean; searchParams?: string }) {
  return <ThemeProvider attribute="class" forcedTheme={dark ? "dark" : "light"}>
    <AdminConsoleProvider>
      <NuqsTestingAdapter searchParams={searchParams} hasMemory>
        <CmsWriteFeedback>{children}</CmsWriteFeedback>
      </NuqsTestingAdapter>
    </AdminConsoleProvider>
  </ThemeProvider>;
}

/** @aiPurpose Host native React Router hooks without changing the site's browser history. @aiUsage Use for collection components requiring loaders, blockers or revalidation. */
export function CmsWorkspaceScenario({ children }: { children: ReactNode }) {
  const router = useMemo(() => createMemoryRouter([{ path: "*", element: children }]), [children]);
  useEffect(() => () => router.dispose(), [router]);
  return <RouterProvider router={router} />;
}

/** @aiPurpose Read the same catalog copy used by the real controls during interaction assertions. @aiUsage Supply the Storybook locale global. */
export async function cmsScenarioMessages(locale: unknown) {
  const { DEFAULT_LOCALE, isKnownLocale } = await import("@xsaas/app/config/i18n/config.ts");
  const { getMessages } = await import("@xsaas/i18n/translator.ts");
  const { clientAdminCmsMessages, clientAdminCmsToolsMediaMessages, clientAdminCmsToolsNavigationMessages, clientAdminCmsToolsPanelMessages, clientAdminEditorMessages, clientAdminCmsToolsIconPickerMessages } = await import("@xsaas/app/generated/i18n/messages.ts");
  const selectedLocale = typeof locale === "string" && isKnownLocale(locale) ? locale : DEFAULT_LOCALE;
  const [cms, media, navigation, panel, editor, icon] = await Promise.all([
    getMessages({ locale: selectedLocale, module: clientAdminCmsMessages }),
    getMessages({ locale: selectedLocale, module: clientAdminCmsToolsMediaMessages }),
    getMessages({ locale: selectedLocale, module: clientAdminCmsToolsNavigationMessages }),
    getMessages({ locale: selectedLocale, module: clientAdminCmsToolsPanelMessages }),
    getMessages({ locale: selectedLocale, module: clientAdminEditorMessages }),
    getMessages({ locale: selectedLocale, module: clientAdminCmsToolsIconPickerMessages }),
  ]);
  return { cms, media, navigation, panel, editor, icon };
}
