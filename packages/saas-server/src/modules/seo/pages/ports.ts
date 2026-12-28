import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import type { ContentPageFactsResult } from "@xsaas/saas-server/modules/content/contracts.ts";
import type { SeoContext } from "../policy/contracts";

export interface SeoPageDependencies {
  readContentFacts(input: { audience: "public" | "admin"; deadlineAt: number }): Promise<ContentPageFactsResult>;
  requireAdmin(): Promise<unknown>;
  now(): number;
  settings: {
    siteName: string;
    siteUrl: string;
    indexingEnabled: boolean;
    enabledLocales: readonly Locale[];
    defaultLocale: Locale;
    collections: SeoContext["collections"];
  };
  readDefaultDescription(input: { locale: Locale }): Promise<string>;
}
