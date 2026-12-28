/** @aiPurpose Resolve custom role names only within the membership's workspace. */
import "server-only";
import type { TeamRepo } from "./repository/index";
import type { TeamAdministration } from "./contracts";

const ROLE_ID_CHUNK_SIZE = 50;

export async function createCustomRoleNameResolver({ repo, memberships }: {
  repo: Pick<TeamRepo, "findRolesByIds">;
  memberships: Parameters<TeamAdministration["createCustomRoleNameResolver"]>[0];
}): Promise<Awaited<ReturnType<TeamAdministration["createCustomRoleNameResolver"]>>> {
  const ids = Array.from(new Set(memberships.filter((member) => !member.isSystemRole).map((member) => member.roleId)));
  const names = new Map<string, { name: string; teamId: string }>();
  for (let start = 0; start < ids.length; start += ROLE_ID_CHUNK_SIZE) {
    for (const role of await repo.findRolesByIds(ids.slice(start, start + ROLE_ID_CHUNK_SIZE))) {
      names.set(role.id, role);
    }
  }
  return (member) => {
    const role = member.isSystemRole ? undefined : names.get(member.roleId);
    return role?.teamId === member.teamId ? role.name : null;
  };
}
