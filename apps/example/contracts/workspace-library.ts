/** @aiPurpose Keep durable Library identities and metadata states separate from current creation admission. */
import { browserOperation } from "@xsaas/saas-server/contracts/browser-operation.ts";
import { z, maxString } from "@xsaas/saas-server/contracts/validation.ts";
import { idField } from "@xsaas/saas-server/contracts/schemas/fields.ts";
import { candidateRefSchema, pageFactsSchema, pageKeySchema } from "@xsaas/saas-server/modules/seo/schemas/seo.schema.ts";
import { ENABLED_LOCALES } from "../config/i18n/config.ts";

export const LIBRARY_NOTE_MAX_LENGTH = 2000;
export const LIBRARY_PAGE_MAX_SIZE = 50;
export const LIBRARY_ARTICLE_MAX_COUNT = 200;

const identifier = idField();
export const libraryNoteSchema = z.object({ note: maxString(LIBRARY_NOTE_MAX_LENGTH) });
// Stored identity survives changes to the application's locale catalog without normalization.
const libraryReferenceSchema = candidateRefSchema.extend({ contentLocale: idField() });
const libraryCreationReferenceSchema = candidateRefSchema.extend({ contentLocale: z.enum(ENABLED_LOCALES) });
export const libraryWorkspaceSchema = z.object({ workspaceId: identifier });
export const libraryEntryKeySchema = libraryWorkspaceSchema.extend({ entryId: identifier });
export const libraryListSchema = libraryWorkspaceSchema.extend({
  cursor: identifier.optional(),
  limit: z.number().int().min(1).max(LIBRARY_PAGE_MAX_SIZE).optional(),
});
export const libraryCreateSchema = libraryWorkspaceSchema.extend({ reference: libraryCreationReferenceSchema, note: libraryNoteSchema.shape.note });
export const libraryReferenceLookupSchema = libraryWorkspaceSchema.extend({ reference: libraryReferenceSchema });
export const libraryUpdateSchema = libraryEntryKeySchema.extend({
  expectedRevision: z.number().int().min(1).max(Number.MAX_SAFE_INTEGER - 1),
  note: libraryNoteSchema.shape.note,
});
export const libraryDeleteSchema = libraryEntryKeySchema.extend({ expectedRevision: libraryUpdateSchema.shape.expectedRevision });

const libraryEntrySchema = z.object({
  id: identifier,
  workspaceId: identifier,
  reference: libraryReferenceSchema,
  note: libraryNoteSchema.shape.note,
  createdByUserId: identifier.nullable(),
  createdAt: z.date(),
  updatedAt: z.date(),
  revision: z.number().int().min(1).max(Number.MAX_SAFE_INTEGER),
});
const availableArticleSchema = z.object({ title: pageFactsSchema.shape.title, pathname: pageKeySchema.shape.pathname });
const libraryContentSchema = z.discriminatedUnion("state", [
  availableArticleSchema.extend({ state: z.literal("available") }),
  z.object({ state: z.literal("unavailable") }),
  z.object({ state: z.literal("unresolved") }),
]);
const libraryItemSchema = libraryEntrySchema.extend({ content: libraryContentSchema });
const libraryPageSchema = z.object({ items: z.array(libraryItemSchema).max(LIBRARY_PAGE_MAX_SIZE), nextCursor: identifier.nullable() });
const libraryChoicesSchema = z.object({
  articles: z.array(availableArticleSchema.extend({ reference: libraryCreationReferenceSchema })).max(LIBRARY_ARTICLE_MAX_COUNT),
});
const libraryDeletedSchema = z.object({ deleted: z.literal(true), entryId: identifier });

export const workspaceLibraryContract = {
  listExampleLibraryEntries: browserOperation({ operationId: "listExampleLibraryEntries", auth: "verified", serverAction: false, browserHttp: true, input: libraryListSchema, output: libraryPageSchema }),
  getExampleLibraryEntry: browserOperation({ operationId: "getExampleLibraryEntry", auth: "verified", serverAction: false, browserHttp: true, input: libraryEntryKeySchema, output: libraryItemSchema }),
  getExampleLibraryChoices: browserOperation({ operationId: "getExampleLibraryChoices", auth: "verified", serverAction: false, browserHttp: true, input: libraryWorkspaceSchema, output: libraryChoicesSchema }),
  findExampleSavedReference: browserOperation({ operationId: "findExampleSavedReference", auth: "verified", serverAction: false, browserHttp: true, input: libraryReferenceLookupSchema, output: libraryItemSchema.nullable() }),
  createExampleLibraryEntry: browserOperation({ operationId: "createExampleLibraryEntry", auth: "verified", serverAction: false, browserHttp: true, rateLimit: "SETTINGS", rateLimitKey: "user", input: libraryCreateSchema, output: libraryEntrySchema }),
  updateExampleLibraryEntry: browserOperation({ operationId: "updateExampleLibraryEntry", auth: "verified", serverAction: false, browserHttp: true, rateLimit: "SETTINGS", rateLimitKey: "user", input: libraryUpdateSchema, output: libraryEntrySchema }),
  deleteExampleLibraryEntry: browserOperation({ operationId: "deleteExampleLibraryEntry", auth: "verified", serverAction: false, browserHttp: true, rateLimit: "SETTINGS", rateLimitKey: "user", input: libraryDeleteSchema, output: libraryDeletedSchema }),
};

export const adminLibraryContract = {
  adminListExampleLibraryEntries: browserOperation({ operationId: "adminListExampleLibraryEntries", auth: "admin", serverAction: false, browserHttp: true, input: libraryListSchema, output: libraryPageSchema }),
  adminGetExampleLibraryEntry: browserOperation({ operationId: "adminGetExampleLibraryEntry", auth: "admin", serverAction: false, browserHttp: true, input: libraryEntryKeySchema, output: libraryItemSchema }),
  adminUpdateExampleLibraryEntry: browserOperation({ operationId: "adminUpdateExampleLibraryEntry", auth: "admin", serverAction: false, browserHttp: true, rateLimit: "SETTINGS", rateLimitKey: "user", input: libraryUpdateSchema, output: libraryEntrySchema }),
  adminDeleteExampleLibraryEntry: browserOperation({ operationId: "adminDeleteExampleLibraryEntry", auth: "admin", serverAction: false, browserHttp: true, rateLimit: "SETTINGS", rateLimitKey: "user", input: libraryDeleteSchema, output: libraryDeletedSchema }),
};

export type LibraryReference = z.output<typeof libraryReferenceSchema>;
export type LibraryEntry = z.output<typeof libraryEntrySchema>;
export type LibraryItem = z.output<typeof libraryItemSchema>;
export type LibraryPage = z.output<typeof libraryPageSchema>;
export type LibraryChoices = z.output<typeof libraryChoicesSchema>;
export type LibraryWorkspace = z.output<typeof libraryWorkspaceSchema>;
export type LibraryList = z.output<typeof libraryListSchema>;
export type LibraryEntryKey = z.output<typeof libraryEntryKeySchema>;
export type LibraryCreate = z.output<typeof libraryCreateSchema>;
export type LibraryUpdate = z.output<typeof libraryUpdateSchema>;
export type LibraryDelete = z.output<typeof libraryDeleteSchema>;

