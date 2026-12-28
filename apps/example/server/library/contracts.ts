/** @aiPurpose Define durable Library storage and live member/staff capabilities without transport authority. */
import type { ContentService } from "@xsaas/saas-server/modules/content/contracts.ts";
import type { TeamService } from "@xsaas/saas-server/modules/teams/contracts.ts";
import type { LibraryChoices, LibraryCreate, LibraryDelete, LibraryEntry, LibraryEntryKey, LibraryItem, LibraryList, LibraryPage, LibraryReference, LibraryUpdate, LibraryWorkspace } from "../../contracts/workspace-library.ts";

export interface LibraryRepo {
  list(input: Required<Pick<LibraryList, "workspaceId" | "limit">> & Pick<LibraryList, "cursor">): Promise<{ entries: LibraryEntry[]; nextCursor: string | null }>;
  find(input: LibraryEntryKey): Promise<LibraryEntry | null>;
  findReference(input: { workspaceId: string; reference: LibraryReference }): Promise<LibraryEntry | null>;
  /** Storage preserves historical identities; the service admits current creation commands. */
  create(input: Omit<LibraryCreate, "reference"> & { reference: LibraryReference; actorId: string; now: Date }): Promise<LibraryEntry | null>;
  update(input: LibraryUpdate & { now: Date }): Promise<LibraryEntry | null>;
  delete(input: LibraryDelete): Promise<boolean>;
}

/** Every method authorizes before reading the application's store. No session or Request crosses this boundary. */
export interface WorkspaceLibrary {
  list(input: LibraryList): Promise<LibraryPage>;
  get(input: LibraryEntryKey): Promise<LibraryItem>;
  choices(input: LibraryWorkspace): Promise<LibraryChoices>;
  findSavedReference(input: { workspaceId: string; reference: LibraryReference }): Promise<LibraryItem | null>;
  create(input: LibraryCreate): Promise<LibraryEntry>;
  update(input: LibraryUpdate): Promise<LibraryEntry>;
  delete(input: LibraryDelete): Promise<{ deleted: true; entryId: string }>;
}

/** Staff authority is separate from workspace membership; there is no caller-controlled bypass. */
export interface LibraryAdministration {
  list: WorkspaceLibrary["list"];
  get: WorkspaceLibrary["get"];
  update: WorkspaceLibrary["update"];
  delete: WorkspaceLibrary["delete"];
}

export interface LibraryDependencies {
  repo: LibraryRepo;
  content: Pick<ContentService, "listCollection">;
  now(): Date;
}

export interface WorkspaceLibraryDependencies extends LibraryDependencies {
  teams: Pick<TeamService, "getTeamForCaller">;
  requireActor(): Promise<{ userId: string }>;
}

export interface LibraryAdministrationDependencies extends LibraryDependencies {
  requireAdmin(): Promise<{ userId: string }>;
}
