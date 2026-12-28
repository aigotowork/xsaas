import { type } from "@orpc/contract";
import { browserOperation } from "@xsaas/saas-server/contracts/browser-operation.ts";
import { teamInviteSchema } from "@xsaas/saas-server/modules/identity/schemas/team-membership.schema.ts";
import { passwordIdentityContract } from "./password-identity";
import type { InvitationAcceptance } from "@xsaas/saas-server/modules/teams/index.ts";

import { registrationIdentityContract } from "./registration-identity";

export { registrationIdentityContract };

export const identityContract = {
  ...passwordIdentityContract,
  ...registrationIdentityContract,
  acceptTeamInvite: browserOperation({ operationId: "acceptTeamInvite", serverAction: "identity", auth: "verified", rateLimit: "SETTINGS", rateLimitKey: "user", input: teamInviteSchema,
    output: type<InvitationAcceptance>() }),
};
