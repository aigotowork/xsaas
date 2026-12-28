/** @aiPurpose Apply the shared active-membership lifetime rule, including permanent personal ownership. */
import { getWorkspaceKind } from "@xsaas/saas-server/modules/workspaces/policy/index.ts";

// A membership grants access only while it is flagged active and not past its expiry.
// Session projections must apply the same test so they cannot resurrect revoked access.
/** @aiPurpose Preserve the team operation policy at its native boundary. @aiUsage Use the same lifetime rule for tenant reads and session hydration; pass a trusted clock boundary for deterministic evaluation. */
export function isMembershipCurrentlyActive({
  isActive,
  expiresAt,
  personalOwnerId,
  now = new Date(),
}: {
  isActive: boolean | number;
  expiresAt: Date | null;
  personalOwnerId?: string | null;
  now?: Date;
}): boolean {
  if (!isActive) {
    return false;
  }

  if (getWorkspaceKind({ personalOwnerId }) === "personal" && expiresAt !== null) {
    return false;
  }

  if (expiresAt && expiresAt.getTime() <= now.getTime()) {
    return false;
  }

  return true;
}

