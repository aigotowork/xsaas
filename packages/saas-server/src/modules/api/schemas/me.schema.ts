import { isoDateSchema, nullableIsoDateSchema } from "@xsaas/saas-server/modules/api/schemas/common.schema.ts";
import { z } from "@xsaas/saas-server/contracts/validation.ts";
import { sessionIdField } from "@xsaas/saas-server/contracts/schemas/fields.ts";

export const meSchema = z.object({
  id: z.string(),
  // Nullable in D1: an account can exist without an email address.
  email: z.string().nullable(),
  firstName: z.string().nullable(),
  lastName: z.string().nullable(),
  role: z.string(),
  avatar: z.string().nullable(),
  preferredLocale: z.string().nullable(),
  emailVerified: nullableIsoDateSchema,
  createdAt: isoDateSchema,
  updatedAt: isoDateSchema,
});

export const sessionSchema = z.object({
  id: z.string(),
  createdAt: isoDateSchema,
  expiresAt: isoDateSchema,
  isCurrentSession: z.boolean(),
  authenticationType: z.string().nullable(),
  country: z.string().nullable(),
  city: z.string().nullable(),
  browser: z.string().nullable(),
  os: z.string().nullable(),
  deviceType: z.string().nullable(),
});

export const sessionListSchema = z.array(sessionSchema);

export const sessionIdParamSchema = z.object({
  sessionId: sessionIdField(),
});
