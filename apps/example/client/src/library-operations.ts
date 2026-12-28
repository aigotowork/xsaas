import { browserActionClient } from "@xsaas/app/generated/browser/client.ts";
import { createBrowserHttpAction } from "@xsaas/saas-client/runtime/browser-http-client.ts";

const MUTATION_REFUSAL_CODES = new Set(["BAD_REQUEST", "VALIDATION_ERROR", "NOT_AUTHORIZED", "UNAUTHORIZED", "FORBIDDEN", "NOT_FOUND", "CONFLICT", "TOO_MANY_REQUESTS", "PAYLOAD_TOO_LARGE", "UNSUPPORTED_MEDIA_TYPE"]);

/** Unknown transport/server outcomes never authorize replay of a write. */
export function isLibraryMutationUnconfirmed(code: string | undefined): boolean {
  return code !== undefined && !MUTATION_REFUSAL_CODES.has(code);
}

export function isLibraryAccessRefused(code: string | undefined): boolean {
  return code === "NOT_AUTHORIZED" || code === "UNAUTHORIZED" || code === "FORBIDDEN" || code === "NOT_FOUND";
}

export const readLibraryEntries = createBrowserHttpAction({ call: browserActionClient.listExampleLibraryEntries });
export const readLibraryEntry = createBrowserHttpAction({ call: browserActionClient.getExampleLibraryEntry });
export const readLibraryChoices = createBrowserHttpAction({ call: browserActionClient.getExampleLibraryChoices });
export const findSavedReference = createBrowserHttpAction({ call: browserActionClient.findExampleSavedReference });
export const createLibraryEntry = createBrowserHttpAction({ call: browserActionClient.createExampleLibraryEntry });
export const updateLibraryEntry = createBrowserHttpAction({ call: browserActionClient.updateExampleLibraryEntry });
export const deleteLibraryEntry = createBrowserHttpAction({ call: browserActionClient.deleteExampleLibraryEntry });
export const readStaffLibraryEntries = createBrowserHttpAction({ call: browserActionClient.adminListExampleLibraryEntries });
export const readStaffLibraryEntry = createBrowserHttpAction({ call: browserActionClient.adminGetExampleLibraryEntry });
export const updateStaffLibraryEntry = createBrowserHttpAction({ call: browserActionClient.adminUpdateExampleLibraryEntry });
export const deleteStaffLibraryEntry = createBrowserHttpAction({ call: browserActionClient.adminDeleteExampleLibraryEntry });
export const selectLibraryWorkspace = createBrowserHttpAction({ call: browserActionClient.updateSelectedTeam });
