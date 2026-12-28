/** @aiPurpose Retain original issuance and one explicit same-key correction without storing issued codes. */
import { minMaxString, z } from "@xsaas/saas-server/contracts/validation.ts";
import { idField } from "@xsaas/saas-server/contracts/schemas/fields.ts";
import { adminPromotionCodeBatchCreateSchema, type AdminPromotionCodeBatchInput } from "@xsaas/saas-server/modules/promotion/schemas/promotion-admin.ts";

const STORAGE_PREFIX = "promotion:issuance:";
export const MAX_ISSUANCE_DRAFT_LENGTH = 16_384;
const refusalSchema = z.enum(["not_found", "not_eligible", "invalid_input"]);
const descriptorSchema = z.strictObject({
  version: z.literal(1), installation: minMaxString({ min: 1, max: 2048 }), staffUserId: idField(),
  command: adminPromotionCodeBatchCreateSchema,
  correction: adminPromotionCodeBatchCreateSchema.nullable(),
  phase: z.enum(["prepared", "dispatched", "refused", "unknown"]),
  attemptId: adminPromotionCodeBatchCreateSchema.shape.requestKey.nullable(),
  refusalCode: refusalSchema.nullable(),
}).refine((value) => (!value.correction || value.correction.requestKey === value.command.requestKey)
  && (value.phase !== "refused" || value.refusalCode !== null)
  && (value.phase === "prepared" || value.attemptId !== null));

interface IssuanceDraftScope { installation: string; staffUserId: string }
export interface SavedIssuanceDraft {
  kind: "saved";
  command: AdminPromotionCodeBatchInput;
  correction: AdminPromotionCodeBatchInput | null;
  phase: "prepared" | "dispatched" | "refused" | "unknown";
  attemptId: string | null;
  refusalCode: "not_found" | "not_eligible" | "invalid_input" | null;
}
export type IssuanceDraftRead = { kind: "empty" } | SavedIssuanceDraft | { kind: "invalid" | "unavailable" };
type DraftStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;
type DraftEvent = { kind: "dispatch"; attemptId: string } | { kind: "refusal"; code: string } | { kind: "unknown" }
  | { kind: "correction"; command: AdminPromotionCodeBatchInput };

/** @aiPurpose Isolate same-tab recovery by installation and current staff account. */
export function issuanceDraftStorageKey(scope: IssuanceDraftScope): string {
  return `${STORAGE_PREFIX}${JSON.stringify([scope.installation, scope.staffUserId])}`;
}

/** @aiPurpose Keep the original alongside at most one latest corrected proposal with exactly the same key. */
export function activeIssuanceCommand(draft: SavedIssuanceDraft): AdminPromotionCodeBatchInput {
  return draft.correction ?? draft.command;
}

/** @aiPurpose Treat corrupt or inaccessible descriptors as unresolved operations, never as empty storage. */
export function readIssuanceDraft({ scope, storage }: { scope: IssuanceDraftScope; storage: DraftStorage }): IssuanceDraftRead {
  try {
    const raw = storage.getItem(issuanceDraftStorageKey(scope));
    if (raw === null) {
      return { kind: "empty" };
    }
    if (raw.length > MAX_ISSUANCE_DRAFT_LENGTH) {
      return { kind: "invalid" };
    }
    const parsed = descriptorSchema.safeParse(JSON.parse(raw));
    if (!parsed.success || parsed.data.installation !== scope.installation || parsed.data.staffUserId !== scope.staffUserId) {
      return { kind: "invalid" };
    }
    const { command, correction, phase, attemptId, refusalCode } = parsed.data;
    return { kind: "saved", command, correction, phase, attemptId, refusalCode };
  } catch (error) {
    return { kind: error instanceof SyntaxError ? "invalid" : "unavailable" };
  }
}

/** @aiPurpose Save and verify a fresh original before any dispatch; existing identities always win. */
export function prepareIssuanceDraft({ scope, storage, command }: {
  scope: IssuanceDraftScope; storage: DraftStorage; command: AdminPromotionCodeBatchInput;
}): IssuanceDraftRead {
  const current = readIssuanceDraft({ scope, storage });
  return current.kind === "empty" ? writeDraft({ scope, storage, draft: {
    kind: "saved", command, correction: null, phase: "prepared", attemptId: null, refusalCode: null,
  } }) : current;
}

/** @aiPurpose Select only authorized local transitions; refusal settles one attempt, never cancels its key. */
export function nextIssuanceDraft({ current, event }: { current: SavedIssuanceDraft; event: DraftEvent }): SavedIssuanceDraft | null {
  switch (event.kind) {
    case "dispatch":
      return { ...current, phase: "dispatched", attemptId: event.attemptId };
    case "refusal": {
      const code = refusalSchema.safeParse(event.code);
      return current.phase === "dispatched" && code.success ? { ...current, phase: "refused", refusalCode: code.data } : null;
    }
    case "unknown":
      return current.phase === "dispatched" ? { ...current, phase: "unknown" } : null;
    case "correction": {
      const parsed = adminPromotionCodeBatchCreateSchema.safeParse(event.command);
      return current.phase === "refused" && parsed.success && parsed.data.requestKey === current.command.requestKey
        ? { ...current, correction: parsed.data, phase: "prepared", attemptId: null } : null;
    }
  }
}

/** @aiPurpose Correlate an outcome with the exact persisted proposal and dispatch attempt. */
export function sameIssuanceDraft({ current, expected }: { current: IssuanceDraftRead; expected: SavedIssuanceDraft }): boolean {
  return current.kind === "saved" && JSON.stringify(current) === JSON.stringify(expected);
}

/** @aiPurpose Guard each persisted proposal/outcome against a stale component or older reply. @aiUsage Matching is synchronous within this tab; independent tabs still rely on native actor/key uniqueness. */
export function updateIssuanceDraft({ scope, storage, expected, event }: {
  scope: IssuanceDraftScope; storage: DraftStorage; expected: SavedIssuanceDraft; event: DraftEvent;
}): { applied: boolean; state: IssuanceDraftRead } {
  const current = readIssuanceDraft({ scope, storage });
  if (!sameIssuanceDraft({ current, expected })) {
    return { applied: false, state: current };
  }
  const next = nextIssuanceDraft({ current: expected, event });
  if (!next) {
    return { applied: false, state: current };
  }
  const state = writeDraft({ scope, storage, draft: next });
  return { applied: state.kind === "saved" && JSON.stringify(state) === JSON.stringify(next), state };
}

/** @aiPurpose Retire only the reconciled original descriptor after an explicit new-command decision. */
export function clearReconciledIssuanceDraft({ scope, storage, expected }: {
  scope: IssuanceDraftScope; storage: DraftStorage; expected: SavedIssuanceDraft;
}): IssuanceDraftRead {
  const current = readIssuanceDraft({ scope, storage });
  if (!sameIssuanceDraft({ current, expected })) {
    return current.kind === "saved" ? { kind: "invalid" } : current;
  }
  try {
    storage.removeItem(issuanceDraftStorageKey(scope));
    return readIssuanceDraft({ scope, storage });
  } catch {
    return { kind: "unavailable" };
  }
}

function writeDraft({ scope, storage, draft }: { scope: IssuanceDraftScope; storage: DraftStorage; draft: SavedIssuanceDraft }): IssuanceDraftRead {
  const { kind: __kind, ...state } = draft;
  const parsed = descriptorSchema.safeParse({ version: 1, ...scope, ...state });
  if (!parsed.success) {
    return { kind: "invalid" };
  }
  const raw = JSON.stringify(parsed.data);
  if (raw.length > MAX_ISSUANCE_DRAFT_LENGTH) {
    return { kind: "invalid" };
  }
  try {
    storage.setItem(issuanceDraftStorageKey(scope), raw);
    if (storage.getItem(issuanceDraftStorageKey(scope)) !== raw) {
      return { kind: "unavailable" };
    }
    return readIssuanceDraft({ scope, storage });
  } catch {
    return { kind: "unavailable" };
  }
}
