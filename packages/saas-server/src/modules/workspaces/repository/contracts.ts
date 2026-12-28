/** @aiPurpose Preserve the personal-owner graph and atomic eligible provisioning. */
import type { Workspace, PersonalWorkspaceOwner } from "@xsaas/saas-server/modules/workspaces/model/index.ts";

export interface PersonalWorkspaceRepo {
  readOwner(userId: string): Promise<PersonalWorkspaceOwner | undefined>;
  readWorkspace(userId: string): Promise<{ team: Workspace; membership: { isActive: number; expiresAt: Date | null; isSystemRole: number; roleId: string } | undefined } | null>;
  /** Commit tenant and permanent owner membership in one batch, rechecking verified/unbanned/unique ownership. Known unique conflicts leave the winning graph for the caller to re-read; other errors propagate. */
  provisionAtomically(input: { userId: string; teamId: string; membershipId: string; name: string; slug: string; now: Date }): Promise<void>;
}
