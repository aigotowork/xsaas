/** @aiPurpose Keep route identity separate from use-intl formatting language tags. */
"use client";

import { createContext } from "react";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";

/** @aiPurpose Carry the registered route locale through localized provider subtrees. @aiUsage Internal provider and useLocale seam. */
export const RouteLocaleContext = createContext<Locale | undefined>(undefined);
