/** @aiPurpose Declare browser-only workspace selection and invitation projections without changing public HTTP visibility. */
import { type } from "@orpc/contract";
import { browserOperation } from "@xsaas/saas-server/contracts/browser-operation.ts";
import { z } from "@xsaas/saas-server/contracts/validation.ts";
import type { TeamService } from "@xsaas/saas-server/modules/teams/index.ts";
import { workspaceSelectionContract } from "./workspace-selection";
import { invitationIdSchema } from "@xsaas/saas-server/modules/identity/schemas/team-membership.schema.ts";

export const workspaceBrowserContract = {
  ...workspaceSelectionContract,
  acceptInvitation: browserOperation({ operationId: "acceptInvitation", serverAction: "workspaces", auth: "verified", rateLimit: "SETTINGS", rateLimitKey: "user", input: invitationIdSchema, output: type<Awaited<ReturnType<TeamService["acceptTeamInvitationById"]>>>() }),
  getPendingInvitationsForCurrentUser: browserOperation({ operationId: "getPendingInvitationsForCurrentUser", serverAction: "workspaces", auth: "verified", input: z.void(), output: type<Awaited<ReturnType<TeamService["getPendingInvitationsForCurrentUser"]>>>() }),
};
