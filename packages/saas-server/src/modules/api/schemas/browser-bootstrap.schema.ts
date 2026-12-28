/** @aiPurpose Validate the application cookie projection and restore dates after native JSON transport. */
import { ROLES_ENUM } from "@xsaas/saas-server/modules/identity/policy/roles.ts";
import { z } from "@xsaas/saas-server/contracts/validation.ts";
import { setUserLocaleSchema } from "@xsaas/saas-server/modules/identity/schemas/locale.schema.ts";
import type { CookieSession } from "@xsaas/saas-server/contracts/types.ts";

const sessionDate = z.union([z.date(), z.iso.datetime().transform((value) => new Date(value))]);

/** @aiPurpose Share the existing cookie-session shape between native server and client validation. @aiUsage Use for browser bootstrap only; machine sessions have a separate projection. */
export const browserSessionSchema = z.object({
  session: z.object({
    kind: z.literal("cookie"),
    id: z.string(),
    userId: z.string(),
    expiresAt: z.number(),
    createdAt: z.number(),
    user: z.object({
      id: z.string(),
      email: z.string().nullable(),
      firstName: z.string().nullable(),
      lastName: z.string().nullable(),
      avatar: z.string().nullable(),
      role: z.enum(ROLES_ENUM),
      emailVerified: z.boolean().nullable(),
      emailVerifiedAt: sessionDate.nullable(),
      preferredLocale: setUserLocaleSchema.shape.locale.nullable(),
      createdAt: sessionDate,
      updatedAt: sessionDate,
      bannedAt: sessionDate.nullable(),
      initials: z.string().optional(),
    }),
    country: z.string().optional(),
    city: z.string().optional(),
    continent: z.string().optional(),
    ip: z.string().nullable().optional(),
    userAgent: z.string().nullable().optional(),
    authenticationType: z.string().optional(),
    teams: z.array(z.object({
      id: z.string(),
      kind: z.enum(["personal", "shared"]),
      name: z.string(),
      slug: z.string(),
      role: z.object({ id: z.string(), name: z.string(), isSystemRole: z.boolean() }),
      permissions: z.array(z.string()),
      // A retired catalog entry must not invalidate an otherwise live cookie session.
      planId: z.custom<SessionWorkspace["planId"]>((value) => value === null || typeof value === "string"),
      subscriptionStatus: z.custom<SessionWorkspace["subscriptionStatus"]>((value) => value === null || typeof value === "string"),
    })).optional(),
    selectedTeam: z.string().optional(),
  }).nullable(),
}) satisfies z.ZodType<{ session: CookieSession | null }>;

export type BrowserSessionResponse = z.infer<typeof browserSessionSchema>;

type SessionWorkspace = NonNullable<CookieSession["teams"]>[number];
