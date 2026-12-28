/** @aiPurpose Provide catalogs, semantic themes and the native accessibility failure gate for stories and portals. */
import type { Decorator, Preview } from "@storybook/nextjs-vite";
import type { ReactNode } from "react";
import { getRouter, useParams, usePathname, useSearchParams } from "@storybook/nextjs-vite/navigation.mock";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { AppIntlProvider as IntlProvider } from "@xsaas/i18n/provider.tsx";
import { useMessages } from "@xsaas/i18n/client.ts";
import { DEFAULT_LOCALE, LOCALES, isKnownLocale } from "@xsaas/app/config/i18n/config.ts";
import { clientAdminEditorMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { LOGO_GRADIENT, LOGO_GRADIENT_ID, LOGO_PLANE_PATHS, LOGO_STROKE_WIDTH, LOGO_VIEW_BOX } from "@xsaas/app/config/constants/logo.ts";
import { loadCatalog } from "@xsaas/i18n/message-catalogs.ts";
import { FeatureValidationProvider } from "@xsaas/saas-client/runtime/feature-validation-provider.tsx";
import { ClientNavigationProvider, type ClientNavigation } from "@xsaas/saas-client/runtime/navigation.tsx";
import { invalidateClientReads } from "@xsaas/saas-client/runtime/completion.ts";
import { BrandMarkProvider } from "@xsaas/ui/assets/families/brand-mark.tsx";
import { EditorMessagesProvider } from "@xsaas/ui/editor/messages.tsx";
import { resetStorybookEffects } from "./mocks/reset";
import { storybookViewportOptions, storybookViewports } from "./viewports";
import "@xsaas/app/host/src/app/globals.css";

const preview: Preview = {
  tags: ["autodocs"],
  initialGlobals: { locale: DEFAULT_LOCALE, theme: "light" },
  globalTypes: {
    locale: { description: "Catalogue language", toolbar: { icon: "globe", items: [...LOCALES] } },
    theme: { description: "Colour theme", toolbar: { icon: "paintbrush", items: ["light", "dark"] } },
  },
  parameters: {
    layout: "fullscreen",
    nextjs: { appDirectory: true },
    a11y: { test: "error" },
    backgrounds: { disable: true },
    viewport: { options: storybookViewportOptions },
  },
  loaders: [
    async ({ globals }) => ({ messages: await loadCatalog(isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE) }),
    async ({ parameters }) => ({
      adminScene: parameters.adminConsole === true
        ? (await import("@xsaas/saas-admin/features/_components/scenarios/admin-scene.preview.tsx")).adminScene
        : undefined,
    }),
  ],
  beforeEach({ globals, parameters }) {
    const viewport: unknown = globals.viewport?.value ?? parameters.viewport?.defaultViewport;
    if ("__vitest_browser__" in globalThis && !parameters.viewport?.disable && !parameters.viewport?.disabled) {
      if (!viewport) {
        throw new Error("Storybook browser projects must select a native viewport before rendering");
      }
      if (viewport === "desktop" || viewport === "mobile") {
        const { width, height } = storybookViewports[viewport];
        if (window.innerWidth !== width || window.innerHeight !== height) {
          throw new Error(`Storybook ${viewport} viewport must be ${width}×${height}; received ${window.innerWidth}×${window.innerHeight}`);
        }
      }
    }
    resetStorybookEffects();
    const root = document.documentElement;
    const previousDark = root.classList.contains("dark");
    const previousLanguage = root.getAttribute("lang");
    root.classList.toggle("dark", globals.theme === "dark");
    root.lang = isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE;
    return () => {
      root.classList.toggle("dark", previousDark);
      if (previousLanguage === null) {
        root.removeAttribute("lang");
      } else {
        root.lang = previousLanguage;
      }
    };
  },
  decorators: [
    (Story, context) => {
      const locale = isKnownLocale(context.globals.locale) ? context.globals.locale : DEFAULT_LOCALE;
      const theme = context.globals.theme === "dark" ? "dark" : "light";
      const adminScene: Decorator | undefined = context.loaded.adminScene;
      if (context.parameters.adminConsole === true && !adminScene) {
        throw new Error("The Storybook adminConsole environment requires its canonical adminScene loader");
      }
      const content = context.parameters.adminConsole === true && adminScene ? adminScene(Story, context) : <Story />;
      return (
        <IntlProvider locale={locale} messages={context.loaded.messages}>
          <StorybookFeatureEnvironment key={context.id}>
            <div className={theme === "dark" ? "dark bg-background text-foreground" : "bg-background text-foreground"} lang={locale}>
              {content}
            </div>
          </StorybookFeatureEnvironment>
        </IntlProvider>
      );
    },
  ],
};

function StorybookFeatureEnvironment({ children }: { children: ReactNode }) {
  const messages = useMessages(clientAdminEditorMessages);
  const pathname = usePathname() ?? "/";
  const search = useSearchParams()?.toString() ?? "";
  const routeParams = useParams() ?? {};
  const params = Object.fromEntries(Object.entries(routeParams).map(([key, value]) => [key, Array.isArray(value) ? value[0] : value]));
  const router = getRouter();
  const navigation: ClientNavigation = {
    ...router, pathname, search, params,
    refresh() {
      router.refresh();
      invalidateClientReads();
    },
  };
  const geometry = { viewBox: LOGO_VIEW_BOX, gradientId: LOGO_GRADIENT_ID, paths: LOGO_PLANE_PATHS, strokeWidth: LOGO_STROKE_WIDTH, gradient: LOGO_GRADIENT };
  return (
    <FeatureValidationProvider>
      <EditorMessagesProvider messages={messages}>
        <BrandMarkProvider geometry={geometry}>
          <ClientNavigationProvider navigation={navigation}>
            <NuqsTestingAdapter searchParams={search} hasMemory>{children}</NuqsTestingAdapter>
          </ClientNavigationProvider>
        </BrandMarkProvider>
      </EditorMessagesProvider>
    </FeatureValidationProvider>
  );
}

/** @aiPurpose Compose native preview catalogs, feature ports and accessibility gates. @aiUsage Storybook and its Vitest addon share this selected-app environment. */
export default preview;
