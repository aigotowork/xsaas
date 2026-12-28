/** @aiPurpose Supply the real catalogs and one comparison environment per supported language. */
import { loadCatalog } from "@xsaas/i18n/message-catalogs.ts";
const en = await loadCatalog("en");
const es = await loadCatalog("es");
const zh = await loadCatalog("zh");
import { LOCALES, type Locale } from "@xsaas/app/config/i18n/config.ts";

export const landingCatalogs = { en, es, zh };

export const landingEnvironments = LOCALES.map((locale) => ({ id: locale, locale })) satisfies { id: string; locale: Locale }[];
