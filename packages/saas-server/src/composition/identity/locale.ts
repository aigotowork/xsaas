/** @aiPurpose Install stored locale preference without registration, billing or profile invalidation. */
import "server-only";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { createAccountLocalePreference } from "@xsaas/saas-server/modules/account/locale.ts";
import { createAccountProfileRepo } from "@xsaas/saas-server/modules/account/repository/profile/index.ts";
import { getCurrentSession } from "./current-session";

export function createApplicationLocalePreference() {
  return { profile: createAccountLocalePreference({ access: { getCurrentSession }, repo: createAccountProfileRepo({ db: getDB() }) }) };
}
