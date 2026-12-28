import { expect, test } from "vitest";
import { ENABLED_LOCALES } from "../../config/i18n/config";
import { localizedPathname } from "@xsaas/i18n/localized-pathname.ts";
import { loadCatalog } from "@xsaas/i18n/message-catalogs.ts";
import { clickAppRole, expectAppPathname, expectAppRole, expectAppText, expectAppTextHidden, getAppCurrentPathname, loadAppFrame } from "./app-frame";

test.each(ENABLED_LOCALES)("landing FAQ and demo handoff work in the real %s application", async (locale) => {
  const messages = await loadCatalog(locale);
  const landing = messages.Landing;
  await loadAppFrame(localizedPathname({ pathname: "/", locale }));
  await expectAppRole("heading", landing.Features.heading, { exact: true });

  // Unlike the Storybook router adapter, this path must hydrate and load the actual sign-in route.
  await clickAppRole("button", landing.Faq.emailTemplates.question, { exact: true });
  await expectAppText(landing.Faq.emailTemplates.answer, { exact: true });
  await clickAppRole("button", landing.Faq.emailTemplates.question, { exact: true });
  await expectAppTextHidden(landing.Faq.emailTemplates.answer, { exact: true });

  await clickAppRole("link", landing.Hero.tryLiveDemo, { exact: true });
  const destination = localizedPathname({ pathname: "/sign-in", locale });
  await expectAppPathname(destination);
  expect(getAppCurrentPathname()).toBe(destination);
});
