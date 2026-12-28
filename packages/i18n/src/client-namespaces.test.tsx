/** @aiPurpose Verify provider supply against both ICU and generated property consumers. */
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { ReactRenderer } from "@storybook/nextjs-vite";
import type { getRouter } from "@storybook/nextjs-vite/navigation.mock";
import { composeStory } from "storybook/preview-api";
import { getStoriesPathsFromConfig } from "storybook/internal/core-server";
import { beforeAll, describe, expect, test, vi } from "vitest";
import preview from "../../../tools/storybook/preview.tsx";
import { storybookStories } from "../../../tools/storybook/story-selection.mjs";
import { clientUsage, scopeEntries, sourceFiles } from "@xsaas/tooling/i18n/client-usage.mjs";
import { resolveApplicationContext } from "@xsaas/tooling/application/context.mjs";
import { useLocale, useMessages } from "./client";
import { getClientMessages } from "./client-messages";
import { ADMIN_MESSAGE_NAMESPACES, CLIENT_MESSAGE_SCOPES, PRODUCT_MESSAGE_NAMESPACES, type ClientMessageScope } from "./client-namespaces";
import { LOCALES } from "@xsaas/app/config/i18n/config.ts";
import { clientCommonMessages, clientErrorsMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { loadCatalog } from "./message-catalogs";
import { AppIntlProvider } from "./provider";
import { AppMountLoading } from "@xsaas/saas-vinext/components/app-mount-loading.tsx";

vi.mock("server-only", () => ({}));
vi.mock("../../../tools/storybook/mocks/reset.ts", () => ({ resetStorybookEffects: vi.fn() }));
vi.mock("@xsaas/app/host/src/app/globals.css", () => ({}));

const APPLICATION = resolveApplicationContext();
// The preview and this package can resolve different pnpm peer instances with separate router state.
const STORYBOOK_NAVIGATION_MODULE = createRequire(new URL("../../../tools/storybook/preview.tsx", import.meta.url))
  .resolve("@storybook/nextjs-vite/navigation.mock");
const SOURCE_ROOTS = [
  ...["host/src", "client/src", "admin/src"].map((directory) => path.join(APPLICATION.appRoot, directory)),
  ...["saas-client", "saas-admin", "saas-vinext", "ui"].map((directory) => path.join(APPLICATION.repoRoot, "packages", directory, "src")),
].filter(existsSync);
const scopeNames = Object.keys(CLIENT_MESSAGE_SCOPES) as Array<keyof typeof CLIENT_MESSAGE_SCOPES>;
const storyFiles = new Set(await getStoriesPathsFromConfig({
  stories: storybookStories({}), configDir: path.join(APPLICATION.repoRoot, "tools/storybook"), workingDir: APPLICATION.repoRoot,
}));

function entryFilesFor(scopeName: keyof typeof CLIENT_MESSAGE_SCOPES): string[] {
  return scopeEntries({ scope: CLIENT_MESSAGE_SCOPES[scopeName], scopes: CLIENT_MESSAGE_SCOPES, root: APPLICATION.appRoot })
    .filter((file) => !storyFiles.has(file));
}

function usageForScope(scopeName: keyof typeof CLIENT_MESSAGE_SCOPES) {
  const scope: ClientMessageScope = CLIENT_MESSAGE_SCOPES[scopeName];
  const boundaryPaths = [
    ...(scope.boundaryPaths ?? []),
    ...Object.entries(CLIENT_MESSAGE_SCOPES)
      .filter(([name]) => name !== scopeName)
      .flatMap(([, candidate]) => [...candidate.entryPaths]),
  ].map((entry) => path.join(APPLICATION.appRoot, entry));
  return clientUsage({ entries: entryFilesFor(scopeName), root: APPLICATION.appRoot, boundaryPaths });
}

function usedNamespaces(scopeName: keyof typeof CLIENT_MESSAGE_SCOPES): string[] {
  return usageForScope(scopeName).namespaces;
}

/** A declared parent path (e.g. "Sidebar") also supplies every namespace below it. */
function isCoveredBy({ declared, namespace }: { declared: readonly string[]; namespace: string }) {
  return declared.some((entry) => entry === namespace || namespace.startsWith(`${entry}.`));
}

describe("client message scopes", () => {
  let storyNamespaces: string[] = [];

  beforeAll(() => {
    if (storyFiles.size === 0) {
      throw new Error("Storybook discovery returned no story files");
    }
    // Discover the shared graph once, independently of locale tests and scanner cache order.
    storyNamespaces = clientUsage({ entries: [...storyFiles], root: APPLICATION.appRoot }).namespaces;
    if (storyNamespaces.length === 0) {
      throw new Error("Storybook discovery returned no message namespaces");
    }
  });

  test("every scope resolves to source files", () => {
    for (const scopeName of scopeNames) {
      expect(entryFilesFor(scopeName).length, `scope "${scopeName}" matched no files`).toBeGreaterThan(0);
    }
  });

  test.each(scopeNames)("the %s provider supplies every namespace its subtree reads", (scopeName) => {
    const declared = CLIENT_MESSAGE_SCOPES[scopeName].namespaces;
    const missing = usedNamespaces(scopeName).filter(
      (namespace) => !isCoveredBy({ declared, namespace }),
    );

    const failure = missing.length
      ? `Add these to CLIENT_MESSAGE_SCOPES.${scopeName}.namespaces in the selected app config/i18n/client-scopes.ts, ` +
        `or the copy renders as raw key paths:\n${missing.join("\n")}`
      : "";
    expect(failure).toBe("");
  });

  test.each(scopeNames)("the %s provider supplies nothing its subtree stopped reading", (scopeName) => {
    const used = usedNamespaces(scopeName);
    const unused = CLIENT_MESSAGE_SCOPES[scopeName].namespaces.filter(
      (declared) => !used.some((namespace) => isCoveredBy({ declared: [declared], namespace })),
    );

    const failure = unused.length
      ? `Remove these from CLIENT_MESSAGE_SCOPES.${scopeName}.namespaces in the selected app config/i18n/client-scopes.ts; ` +
        `they ship in every RSC payload for this group and nothing reads them:\n${unused.join("\n")}`
      : "";
    expect(failure).toBe("");
  });

  test.each(LOCALES)("SPA roots supply actual localized resources and shared feedback in %s", async (locale) => {
    const catalog = await loadCatalog(locale);
    for (const scopeName of ["product", "admin"] as const) {
      const messages = await getClientMessages({ locale, namespaces: CLIENT_MESSAGE_SCOPES[scopeName].namespaces });
      for (const namespace of usedNamespaces(scopeName)) {
        expect(messages, `${scopeName}: ${namespace}`).toHaveProperty(`Client.${namespace}`);
      }
      expect(messages).not.toHaveProperty("Emails");
      expect(messages).not.toHaveProperty("Server");
      const html = renderToStaticMarkup(<AppIntlProvider locale={locale} messages={messages}><DashboardFeedbackProbe /></AppIntlProvider>);
      expect(html).toContain(renderToStaticMarkup(createElement("span", null, catalog.Client.Common.cancel)));
      expect(html).toContain(renderToStaticMarkup(createElement("span", null, catalog.Client.Errors.unexpected)));
    }
  });

  test("standalone and host-mounted SPA loaders use the declared root supply", () => {
    expect(PRODUCT_MESSAGE_NAMESPACES).toBe(CLIENT_MESSAGE_SCOPES.product.namespaces);
    expect(ADMIN_MESSAGE_NAMESPACES).toBe(CLIENT_MESSAGE_SCOPES.admin.namespaces);
  });

  test("the product provider reaches lazy checkout and mounted settings breadcrumbs", () => {
    const { files } = usageForScope("product");
    expect(files).toContain(path.join(APPLICATION.repoRoot, "packages/saas-client/src/features/dashboard/teams/[teamSlug]/billing/_components/stripe-payment-form.tsx"));
    expect(files).toContain(path.join(APPLICATION.repoRoot, "packages/saas-client/src/features/settings/settings-breadcrumbs.tsx"));
  });

  test("the root provider owns mount fallbacks and stops at the SPA providers", () => {
    const { files } = usageForScope("root");
    expect(files).toContain(path.join(APPLICATION.repoRoot, "packages/saas-vinext/src/components/app-mount-loading.tsx"));
    for (const entry of [...CLIENT_MESSAGE_SCOPES.product.entryPaths, ...CLIENT_MESSAGE_SCOPES.admin.entryPaths]) {
      expect(files).not.toContain(path.join(APPLICATION.appRoot, entry));
    }
  });

  test("nested blog and docs providers own their native consumers beneath the marketing provider", () => {
    const marketing = usageForScope("marketing");
    const nestedConsumers = {
      blog: ["[slug]/not-found.tsx", "_components/cms-entry-tags-overflow.tsx"],
      docs: [
        "_components/copy-docs-markdown-button.tsx",
        "_components/docs-guide-links.tsx",
        "_components/docs-search.tsx",
        "_components/docs-sidebar.tsx",
        "_components/mobile-docs-nav.tsx",
        "api/_components/api-reference-filter.tsx",
      ],
    };
    for (const scopeName of ["blog", "docs"] as const) {
      const nested = usageForScope(scopeName);
      for (const relative of nestedConsumers[scopeName]) {
        const file = path.join(APPLICATION.appRoot, CLIENT_MESSAGE_SCOPES[scopeName].entryPaths[0], relative);
        expect(nested.files, `${scopeName}: ${relative}`).toContain(file);
        expect(marketing.files, `marketing must retain its own provider boundary: ${relative}`).not.toContain(file);
      }
    }
  });

  test.each(LOCALES)("the actual host mount fallback has localized root supply in %s", async (locale) => {
    const messages = await getClientMessages({ locale, namespaces: CLIENT_MESSAGE_SCOPES.root.namespaces });
    const catalog = await loadCatalog(locale);
    const html = renderToStaticMarkup(<AppIntlProvider locale={locale} messages={messages}><AppMountLoading /></AppIntlProvider>);
    expect(html).toContain('role="status"');
    expect(html).toContain(catalog.Client.Common.navigationLoading);
  });

  // Without this a client component added outside every scope would silently render raw key paths:
  // no provider names its namespace, and the per-scope checks above would never see the file.
  test("every translation call site has a route scope or the configured Storybook provider", () => {
    const covered = new Set(scopeNames.flatMap((scopeName) => [...usageForScope(scopeName).files]));
    const orphans = SOURCE_ROOTS.flatMap(sourceFiles)
      .filter((file) => !covered.has(file) && !storyFiles.has(file) && clientUsage({ entries: [file], followImports: false, root: APPLICATION.appRoot }).namespaces.length > 0)
      .map((file) => path.relative(APPLICATION.repoRoot, file));

    const failure = orphans.length
      ? `No client message scope reaches these files, so no provider supplies their namespaces — ` +
        `add the route group to CLIENT_MESSAGE_SCOPES:\n${orphans.join("\n")}`
      : "";
    expect(failure).toBe("");
  });

  test.each(LOCALES)("the actual Storybook loader and decorator supply story namespaces in %s", async (locale) => {
    const messages = await loadCatalog(locale);
    // Initialize the preview's own native factory before rendering its decorators.
    // Its runtime export is missing from the installed framework declaration file.
    const { createNavigation } = await vi.importActual<{
      createNavigation: () => ReturnType<typeof getRouter>;
    }>(STORYBOOK_NAVIGATION_MODULE);
    createNavigation();
    const ProviderProbe = composeStory<ReactRenderer>({
      globals: { locale },
      render: (_args, { loaded }) => {
        for (const namespace of storyNamespaces) {
          expect(loaded.messages).toHaveProperty(`Client.${namespace}`);
        }
        return createElement(StorybookMessagesProbe);
      },
    }, { title: "I18n/Host provider" }, {
      ...preview,
      // This SSR contract exercises loading and provider supply; DOM effects belong to browser scenes.
      beforeEach: undefined,
    });
    await ProviderProbe.load();
    const html = renderToStaticMarkup(createElement(ProviderProbe));
    expect(html).toContain(`data-route-locale="${locale}"`);
    expect(html).toContain(renderToStaticMarkup(createElement("span", null, messages.Client.Common.cancel)));
  });
});

function StorybookMessagesProbe() {
  const t = useMessages(clientCommonMessages);
  const locale = useLocale();
  return createElement("div", { "data-route-locale": locale }, createElement("span", null, t.cancel()));
}

function DashboardFeedbackProbe() {
  const common = useMessages(clientCommonMessages);
  const errors = useMessages(clientErrorsMessages);
  return createElement("div", null, createElement("span", null, common.cancel()), createElement("span", null, errors.unexpected()));
}
