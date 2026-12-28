/** @aiPurpose Pure workspace identity, access and session-selection rules shared by all surfaces. */

import { SYSTEM_ROLES_ENUM, TEAM_PERMISSIONS } from "@xsaas/saas-server/modules/teams/policy/team-roles.ts";
import { WORKSPACE_MODE, type WorkspaceKind, type WorkspaceMode } from "@xsaas/app/config/constants/workspaces.ts";

const PERSONAL_PERMISSIONS: ReadonlySet<string> = new Set([
  TEAM_PERMISSIONS.ACCESS_DASHBOARD,
  TEAM_PERMISSIONS.ACCESS_BILLING,
  TEAM_PERMISSIONS.EDIT_TEAM_SETTINGS,
  TEAM_PERMISSIONS.MANAGE_API_KEYS,
]);

export function getWorkspaceKind({ personalOwnerId }: { personalOwnerId: string | null | undefined }): WorkspaceKind {
  return personalOwnerId === null || personalOwnerId === undefined ? "shared" : "personal";
}

// The owner relation narrows membership rights even when a corrupt foreign membership exists.
export function getWorkspacePermissions({
  personalOwnerId,
  userId,
  roleId,
  isSystemRole,
  permissions,
}: {
  personalOwnerId: string | null | undefined;
  userId: string;
  roleId: string;
  isSystemRole: boolean;
  permissions: readonly string[];
}): string[] {
  if (getWorkspaceKind({ personalOwnerId }) === "shared") {
    return [...permissions];
  }

  if (personalOwnerId !== userId || !isSystemRole || roleId !== SYSTEM_ROLES_ENUM.OWNER) {
    return [];
  }

  return permissions.filter((permission) => PERSONAL_PERMISSIONS.has(permission));
}

export function isSharedWorkspaceCreationEnabled(mode: WorkspaceMode = WORKSPACE_MODE): boolean {
  return mode === "teams";
}

// Seat-only add-ons cannot grant usable capacity to a workspace with a permanent single owner.
export function isWorkspaceAddonAvailable({
  kind,
  limits,
}: {
  kind: WorkspaceKind;
  limits?: { seats?: number; projects?: number };
}): boolean {
  return kind === "shared" || (limits?.seats ?? 0) <= 0 || (limits?.projects ?? 0) > 0;
}

// Personal-mode generic billing must never follow a stale shared selection.
export function selectWorkspace<T extends { id: string; kind?: WorkspaceKind }>({
  teams,
  selectedTeamId,
  mode = WORKSPACE_MODE,
}: {
  teams: readonly T[];
  selectedTeamId?: string;
  mode?: WorkspaceMode;
}): T | undefined {
  const personal = teams.find((team) => team.kind === "personal");

  if (mode === "personal") {
    return personal;
  }

  return teams.find((team) => team.id === selectedTeamId) ?? personal ?? teams[0];
}
