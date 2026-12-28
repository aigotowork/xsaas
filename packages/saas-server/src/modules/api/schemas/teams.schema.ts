import { z } from "@xsaas/saas-server/contracts/validation.ts";
import { nullableIsoDateSchema } from "@xsaas/saas-server/modules/api/schemas/common.schema.ts";
import { renameTeamSchema } from "@xsaas/saas-server/modules/identity/schemas/team.schema.ts";

// The rename body drops `teamId`: the path already carries it, and accepting it twice would
// let a request address two different teams.
export const updateTeamSchema = renameTeamSchema.omit({ "teamId": true });

export const teamSchema = z.object({
  id: z.string(),
  kind: z.enum(["personal", "shared"]),
  name: z.string(),
  slug: z.string(),
  description: z.string().nullable(),
  avatarUrl: z.string().nullable(),
  role: z.object({
    id: z.string(),
    name: z.string(),
  }),
});

export const teamListSchema = z.array(teamSchema);

export const teamBillingSchema = z.object({
  planId: z.string(),
  planName: z.string(),
  status: z.string().nullable(),
  interval: z.string().nullable(),
  // Active add-on units keyed by add-on id; empty on the free plan.
  addons: z.record(z.string(), z.number()),
  planExpiresAt: nullableIsoDateSchema,
  cancelAtPeriodEnd: z.boolean(),
  needsPaymentAction: z.boolean(),
});
