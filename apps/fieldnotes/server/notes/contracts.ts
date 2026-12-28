/** @aiPurpose Define the Fieldnotes's workspace-owned notes and persistence boundary. */

/** @aiPurpose Describe editable content within one workspace. @aiUsage Revision is compared on save; IDs and timestamps are assigned by storage. */
export interface Note {
  id: string;
  workspaceId: string;
  title: string;
  body: string;
  revision: number;
  createdAt: Date;
  updatedAt: Date;
}

/** @aiPurpose Supply only the note storage used by application commands. @aiUsage Every read and update includes workspaceId; update returns null on a stale revision. */
export interface NotesRepository {
  list(input: { workspaceId: string }): Promise<Note[]>;
  create(input: { workspaceId: string; title: string; body: string; now: Date }): Promise<Note>;
  update(input: { workspaceId: string; id: string; title: string; body: string; revision: number; now: Date }): Promise<Note | null>;
}

export interface WorkspaceAccess {
  requireWorkspacePermission(input: { workspaceId: string; permission: "access_dashboard" }): Promise<void>;
}
