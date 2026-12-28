/** @aiPurpose Verify that framework recovery can render without the root layout's translation context. */
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { expect, test, vi } from "vitest";
import { ENABLED_LOCALES } from "@xsaas/app/config/i18n/config.ts";
import { clientPublicSiteDiscoveryMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { localizedPathname } from "@xsaas/i18n/localized-pathname.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";

const request = vi.hoisted(() => ({ getLocale: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@xsaas/saas-vinext/i18n/server.ts", () => ({ getLocale: request.getLocale }));
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useRouter: () => ({ refresh: vi.fn() }),
}));

const { default: NotFound } = await import("./not-found");

test.each(ENABLED_LOCALES)("renders standalone recovery with %s copy and localized exits", async (locale) => {
  request.getLocale.mockResolvedValue(locale);
  const t = await getMessages({ locale, module: clientPublicSiteDiscoveryMessages });

  const html = renderToStaticMarkup(await NotFound());

  expect(html).toContain(renderToStaticMarkup(createElement("h1", null, t.notFoundTitle())));
  expect(html).toContain(`href="${localizedPathname({ pathname: "/", locale })}"`);
  expect(html).toContain(`href="${localizedPathname({ pathname: "/feedback", locale })}"`);
});
