/** @aiPurpose Declare safe current-account facts and the caller's minimal self-session view. */
import type Stripe from "stripe";
import type { UserRole } from "@xsaas/saas-server/modules/identity/policy/roles.ts";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import type { ParsedUserAgent, SessionWithMeta } from "@xsaas/saas-server/contracts/types.ts";

/** Safe current-account facts; never native credentials or proof material. */
export interface SessionUser {
  id: string;
  email: string | null;
  firstName: string | null;
  lastName: string | null;
  role: UserRole;
  emailVerified: boolean | null;
  emailVerifiedAt: Date | null;
  avatar: string | null;
  preferredLocale: Locale | null;
  createdAt: Date;
  updatedAt: Date;
  bannedAt: Date | null;
}

export interface SessionMembership {
  teamId: string;
  roleId: string;
  isSystemRole: number;
  isActive: number;
  expiresAt: Date | null;
  team: {
    personalOwnerId: string | null;
    name: string;
    slug: string;
    subscriptionPlanId: string | null;
    subscriptionStatus: Stripe.Subscription.Status | null;
  };
}

export interface SessionCustomRole {
  id: string;
  teamId: string;
  name: string;
  permissions: string[];
}

/** @aiUsage Project existing AccountSessions results by explicit fields; preserve native optional values and omit raw UA, IP, principal and workspace data. */
export interface SelfSessionView extends Pick<SessionWithMeta, "id" | "createdAt" | "expiresAt" | "isCurrentSession" | "authenticationType" | "country" | "city"> {
  parsedUserAgent?: Pick<ParsedUserAgent, "browser" | "device" | "os">;
}
