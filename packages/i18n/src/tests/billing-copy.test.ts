/** @aiPurpose Verify count grammar and complete recurring-price messages across authored locales. */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";

import { LOCALES } from "@xsaas/app/config/i18n/config.ts";
import { clientAdminCustomerApiKeysMessages, clientCommonMessages, clientDashboardBillingMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { getMessages } from "../translator";

describe("reviewed count and billing copy", () => {
  test.each(LOCALES)("formats 0/1/2/large counts with locale grammar in %s", async (locale) => {
    const [common, apiKeys] = await Promise.all([
      getMessages({ locale, module: clientCommonMessages }),
      getMessages({ locale, module: clientAdminCustomerApiKeysMessages }),
    ]);
    const number = new Intl.NumberFormat(locale);
    const plural = new Intl.PluralRules(locale);
    for (const format of [common.moreTags, apiKeys.total]) {
      for (const count of [0, 1, 2, 1000]) {
        expect(format({ count })).toContain(number.format(count));
        expect(format({ count })).not.toContain("{");
      }
      if (plural.select(1) !== plural.select(2)) {
        const singular = format({ count: 1 }).replace(number.format(1), "#");
        const multiple = format({ count: 2 }).replace(number.format(2), "#");
        expect(singular).not.toBe(multiple);
      }
    }
  });

  test.each(LOCALES)("shares complete rich and plain price messages in %s", async (locale) => {
    const msg = await getMessages({ locale, module: clientDashboardBillingMessages });
    const price = "AMOUNT";
    for (const format of [msg.recurringPrice, msg.addonUnitPrice]) {
      const monthly = format.markup({ price, interval: "month", period: (chunks) => chunks });
      const yearly = format.markup({ price, interval: "year", period: (chunks) => chunks });
      expect(monthly).not.toBe(yearly);
      for (const interval of ["month", "year"] as const) {
        const plain = format.markup({ price, interval, period: (chunks) => chunks });
        const rich = format.rich({ price, interval, period: (chunks) => createElement("span", null, chunks) });
        const html = renderToStaticMarkup(createElement("div", null, rich));
        expect(plain.split(price)).toHaveLength(2);
        expect(plain).not.toContain("<period>");
        expect(html.replace(/<[^>]+>/g, "")).toBe(plain);
      }
    }
  });
});
