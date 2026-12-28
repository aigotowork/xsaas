/** @aiPurpose Enforce native account/team audience boundaries with the selected product's typed user-facing refusal reasons. */
import "server-only";

import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { getAudienceTeamId } from "./principal";
import type { OperationAudienceGuard } from "./operation";

/** @aiPurpose Refuse a team-scoped credential outside its team. @aiUsage Call before reading team data; an absent team id fails closed for team credentials. */
export function assertTeamAudience(teamId: string | undefined): void {
  const audienceTeamId = getAudienceTeamId();

  if (audienceTeamId === null || audienceTeamId === teamId) {
    return;
  }

  throw new ActionError("FORBIDDEN", {
    key: "Client.Settings.ApiKeys.errorTeamKeyOtherTeam",
    params: { teamId: audienceTeamId },
  });
}

/** @aiPurpose Confine account operations to account-wide credentials. @aiUsage Call before account-level services; cookie sessions retain their original unrestricted audience. */
export function assertAccountAudience(): void {
  const audienceTeamId = getAudienceTeamId();

  if (audienceTeamId === null) {
    return;
  }

  throw new ActionError("FORBIDDEN", {
    key: "Client.Settings.ApiKeys.errorTeamKeyAccountOnly",
    params: { teamId: audienceTeamId },
  });
}

/** @aiPurpose Bind operation audience policy to the canonical native guards. @aiUsage Inject into applications selecting account/team bearer operations. */
export function assertOperationAudience({ audience, teamId }: Parameters<OperationAudienceGuard>[0]): void {
  if (audience === "account") {
    assertAccountAudience();
  } else {
    assertTeamAudience(teamId);
  }
}
