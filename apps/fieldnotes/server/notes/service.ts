/** @aiPurpose Authorize note access through the selected shared workspace policy. */
import "server-only";
import type { WorkspaceAccess } from "./contracts.ts";
import type { NotesRepository } from "./contracts.ts";

/** @aiPurpose Create this App's notes use cases with invocation-scoped capabilities. @aiUsage Inject live workspace access, this App's repository and a clock; no selected-team cookie grants access. */
export function createNotesService({ workspaceAccess, notesRepo, now }: {
  workspaceAccess: WorkspaceAccess;
  notesRepo: NotesRepository;
  now: () => Date;
}) {
  return {
    async list(input: { workspaceId: string }) {
      await workspaceAccess.requireWorkspacePermission({ workspaceId: input.workspaceId, permission: "access_dashboard" });
      return notesRepo.list(input);
    },
    async create(input: { workspaceId: string; title: string; body: string }) {
      await workspaceAccess.requireWorkspacePermission({ workspaceId: input.workspaceId, permission: "access_dashboard" });
      return notesRepo.create({ ...input, now: now() });
    },
    async update(input: { workspaceId: string; id: string; title: string; body: string; revision: number }) {
      await workspaceAccess.requireWorkspacePermission({ workspaceId: input.workspaceId, permission: "access_dashboard" });
      return notesRepo.update({ ...input, now: now() });
    },
  };
}
