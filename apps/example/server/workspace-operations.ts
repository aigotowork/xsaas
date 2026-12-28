import "server-only";
import { implement } from "@orpc/server";
import { operationMiddleware, type OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";
import { workspaceLibraryContract, adminLibraryContract } from "../contracts/workspace-library.ts";
import type { LibraryAdministration, WorkspaceLibrary } from "./library/index.ts";

const workspace = implement(workspaceLibraryContract).$context<{ operation: OperationContext; library: WorkspaceLibrary }>().use(operationMiddleware);
export const workspaceLibraryRouter = workspace.router({
  listExampleLibraryEntries: workspace.listExampleLibraryEntries.handler(({ input, context }) => context.library.list(input)),
  getExampleLibraryEntry: workspace.getExampleLibraryEntry.handler(({ input, context }) => context.library.get(input)),
  getExampleLibraryChoices: workspace.getExampleLibraryChoices.handler(({ input, context }) => context.library.choices(input)),
  findExampleSavedReference: workspace.findExampleSavedReference.handler(({ input, context }) => context.library.findSavedReference(input)),
  createExampleLibraryEntry: workspace.createExampleLibraryEntry.handler(({ input, context }) => context.library.create(input)),
  updateExampleLibraryEntry: workspace.updateExampleLibraryEntry.handler(({ input, context }) => context.library.update(input)),
  deleteExampleLibraryEntry: workspace.deleteExampleLibraryEntry.handler(({ input, context }) => context.library.delete(input)),
});

const staff = implement(adminLibraryContract).$context<{ operation: OperationContext; library: LibraryAdministration }>().use(operationMiddleware);
export const adminLibraryRouter = staff.router({
  adminListExampleLibraryEntries: staff.adminListExampleLibraryEntries.handler(({ input, context }) => context.library.list(input)),
  adminGetExampleLibraryEntry: staff.adminGetExampleLibraryEntry.handler(({ input, context }) => context.library.get(input)),
  adminUpdateExampleLibraryEntry: staff.adminUpdateExampleLibraryEntry.handler(({ input, context }) => context.library.update(input)),
  adminDeleteExampleLibraryEntry: staff.adminDeleteExampleLibraryEntry.handler(({ input, context }) => context.library.delete(input)),
});
