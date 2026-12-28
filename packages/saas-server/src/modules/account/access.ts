/** @aiPurpose Require native current identity independently of profile mutation and CMS effects. */
import type { CurrentSession } from "@xsaas/saas-server/contracts/types.ts";

export interface AccountAccess {
  getCurrentSession(): Promise<CurrentSession | null>;
  requireVerifiedEmail(): Promise<CurrentSession>;
}
