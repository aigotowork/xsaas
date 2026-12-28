/** @aiPurpose Verify unknown issuance cannot rotate identity through browser persistence failures. */
import { expect, test } from "vitest";
import { activeIssuanceCommand, clearReconciledIssuanceDraft, issuanceDraftStorageKey, MAX_ISSUANCE_DRAFT_LENGTH, nextIssuanceDraft, prepareIssuanceDraft, readIssuanceDraft, sameIssuanceDraft, updateIssuanceDraft, type SavedIssuanceDraft } from "./code-issuance-draft";

const scope = { installation: "https://staff.example.test", staffUserId: "operator" };
const command = { requestKey: "Case-Sensitive-Key ", campaignId: "campaign", ruleKey: "redeem", label: " Original batch ", count: 100,
  batchMaximumClaims: 100, maximumClaims: 1, maximumUserClaims: 1, startsAt: 1793502000123, endsAt: 1793588400456 };

test("stores normalized original terms, exact dates and case-sensitive key without issued secrets", () => {
  const storage = memoryStorage();
  const expected = { kind: "saved", command: { ...command, label: "Original batch" }, correction: null, phase: "prepared", attemptId: null, refusalCode: null };
  expect(prepareIssuanceDraft({ scope, storage, command })).toEqual(expected);
  expect(readIssuanceDraft({ scope, storage })).toEqual(expected);
  const raw = storage.getItem(issuanceDraftStorageKey(scope))!;
  expect(raw.length).toBeLessThanOrEqual(MAX_ISSUANCE_DRAFT_LENGTH);
  expect(Object.keys(JSON.parse(raw).command)).toEqual(Object.keys(command));
  expect(raw).not.toMatch(/"code"|"codes"|authorization|credential|token/);
  expect(prepareIssuanceDraft({ scope, storage, command: { ...command, requestKey: "replacement", startsAt: command.startsAt + 5000 } })).toEqual(expected);
});

test("other staff and installations have independent storage and copied envelopes are rejected", () => {
  const storage = memoryStorage();
  prepareIssuanceDraft({ scope, storage, command });
  for (const foreign of [{ ...scope, staffUserId: "other" }, { ...scope, installation: "https://other.example.test" }]) {
    expect(readIssuanceDraft({ scope: foreign, storage })).toEqual({ kind: "empty" });
    storage.setItem(issuanceDraftStorageKey(foreign), storage.getItem(issuanceDraftStorageKey(scope))!);
    expect(readIssuanceDraft({ scope: foreign, storage })).toEqual({ kind: "invalid" });
  }
});

test.each(["{", "null", "[]", "x".repeat(MAX_ISSUANCE_DRAFT_LENGTH + 1), JSON.stringify({ version: 1, ...scope, command: { ...command, code: "secret" } })])("corrupt/oversized descriptors block replacement (%#)", (raw) => {
  const storage = memoryStorage();
  storage.setItem(issuanceDraftStorageKey(scope), raw);
  expect(readIssuanceDraft({ scope, storage })).toEqual({ kind: "invalid" });
  expect(prepareIssuanceDraft({ scope, storage, command })).toEqual({ kind: "invalid" });
  expect(storage.getItem(issuanceDraftStorageKey(scope))).toBe(raw);
});

test("unavailable reads, failed writes and silent/mismatched readback never authorize dispatch", () => {
  const storage = memoryStorage();
  const denied = () => { throw new Error("storage denied"); };
  expect(readIssuanceDraft({ scope, storage: { ...storage, getItem: denied } })).toEqual({ kind: "unavailable" });
  expect(prepareIssuanceDraft({ scope, command, storage: { ...storage, setItem: denied } })).toEqual({ kind: "unavailable" });
  expect(prepareIssuanceDraft({ scope, command, storage: { ...storage, setItem: () => {} } })).toEqual({ kind: "unavailable" });
  expect(prepareIssuanceDraft({ scope, command, storage: { ...storage, setItem: (key) => storage.setItem(key, "{}") } })).toEqual({ kind: "unavailable" });
});

test("explicit retirement matches the entire original body and verifies removal", () => {
  const storage = memoryStorage();
  const prepared = prepareIssuanceDraft({ scope, storage, command });
  if (prepared.kind !== "saved") {
    throw new Error("fixture not saved");
  }
  expect(clearReconciledIssuanceDraft({ scope, storage, expected: { ...prepared, command: { ...prepared.command, endsAt: prepared.command.endsAt + 1 } } })).toEqual({ kind: "invalid" });
  expect(readIssuanceDraft({ scope, storage })).toEqual(prepared);
  expect(clearReconciledIssuanceDraft({ scope, storage: { ...storage, removeItem: () => {} }, expected: prepared })).toEqual(prepared);
  expect(clearReconciledIssuanceDraft({ scope, storage, expected: prepared })).toEqual({ kind: "empty" });
  expect(prepareIssuanceDraft({ scope, storage, command: { ...command, requestKey: "intentional-next" } })).toMatchObject({ kind: "saved", command: { requestKey: "intentional-next" } });
});

function memoryStorage() {
  const entries = new Map<string, string>();
  return {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => { entries.set(key, value); },
    removeItem: (key: string) => { entries.delete(key); },
  };
}

test("a confirmed exact refusal permits one corrected proposal under the retained key and preserves both bodies across reload", () => {
  const storage = memoryStorage();
  const initial = saved(prepareIssuanceDraft({ scope, storage, command }));
  const dispatched = saved(change({ storage, expected: initial, event: { kind: "dispatch", attemptId: "first-attempt" } }));
  const refused = saved(change({ storage, expected: dispatched, event: { kind: "refusal", code: "not_eligible" } }));
  const correction = { ...initial.command, ruleKey: "ready-rule", label: "Corrected", endsAt: command.endsAt - 1000 };
  const corrected = saved(change({ storage, expected: refused, event: { kind: "correction", command: correction } }));
  expect(corrected.command).toEqual(initial.command);
  expect(corrected.correction).toEqual(correction);
  expect(activeIssuanceCommand(corrected)).toEqual(correction);
  expect(readIssuanceDraft({ scope, storage })).toEqual(corrected);
  expect(activeIssuanceCommand(corrected).requestKey).toBe(command.requestKey);
  expect(storage.getItem(issuanceDraftStorageKey(scope))!.length).toBeLessThanOrEqual(MAX_ISSUANCE_DRAFT_LENGTH);
});

test("unknown cannot unlock edits, but a later exact replay refusal can authorize same-key correction", () => {
  const storage = memoryStorage();
  const initial = saved(prepareIssuanceDraft({ scope, storage, command }));
  const first = saved(change({ storage, expected: initial, event: { kind: "dispatch", attemptId: "lost-attempt" } }));
  const unknown = saved(change({ storage, expected: first, event: { kind: "unknown" } }));
  expect(nextIssuanceDraft({ current: unknown, event: { kind: "correction", command: { ...command, label: "edited" } } })).toBeNull();
  const replay = saved(change({ storage, expected: unknown, event: { kind: "dispatch", attemptId: "explicit-replay" } }));
  const refused = saved(change({ storage, expected: replay, event: { kind: "refusal", code: "not_found" } }));
  expect(nextIssuanceDraft({ current: refused, event: { kind: "correction", command: { ...command, requestKey: "replacement" } } })).toBeNull();
  expect(nextIssuanceDraft({ current: refused, event: { kind: "correction", command: { ...command, label: "edited" } } })).toMatchObject({ phase: "prepared", command: initial.command, correction: { requestKey: command.requestKey } });
});

test.each(["request_conflict", "not_ready", "FORBIDDEN", "unknown", "validation_error"])("%s never becomes correction authority", (code) => {
  const initial = saved(prepareIssuanceDraft({ scope, storage: memoryStorage(), command }));
  const dispatched = nextIssuanceDraft({ current: initial, event: { kind: "dispatch", attemptId: "attempt" } })!;
  expect(nextIssuanceDraft({ current: dispatched, event: { kind: "refusal", code } })).toBeNull();
});

test("old response and old proposal cannot overwrite a newer saved attempt or correction", () => {
  const storage = memoryStorage();
  const initial = saved(prepareIssuanceDraft({ scope, storage, command }));
  const first = saved(change({ storage, expected: initial, event: { kind: "dispatch", attemptId: "first" } }));
  const second = saved(change({ storage, expected: first, event: { kind: "dispatch", attemptId: "second" } }));
  expect(updateIssuanceDraft({ scope, storage, expected: first, event: { kind: "refusal", code: "not_found" } })).toEqual({ applied: false, state: second });
  const refused = saved(change({ storage, expected: second, event: { kind: "refusal", code: "invalid_input" } }));
  const corrected = saved(change({ storage, expected: refused, event: { kind: "correction", command: { ...command, label: "corrected" } } }));
  expect(sameIssuanceDraft({ current: corrected, expected: first })).toBe(false);
  expect(updateIssuanceDraft({ scope, storage, expected: second, event: { kind: "unknown" } })).toEqual({ applied: false, state: corrected });
  expect(readIssuanceDraft({ scope, storage })).toEqual(corrected);
});

test("failed refusal/correction persistence leaves the original identity and does not authorize dispatch", () => {
  const storage = memoryStorage();
  const initial = saved(prepareIssuanceDraft({ scope, storage, command }));
  const first = saved(change({ storage, expected: initial, event: { kind: "dispatch", attemptId: "first" } }));
  const denied = { ...storage, setItem: () => { throw new Error("denied"); } };
  expect(updateIssuanceDraft({ scope, storage: denied, expected: first, event: { kind: "refusal", code: "not_found" } })).toEqual({ applied: false, state: { kind: "unavailable" } });
  expect(readIssuanceDraft({ scope, storage })).toEqual(first);
  const refused = saved(change({ storage, expected: first, event: { kind: "refusal", code: "not_found" } }));
  expect(updateIssuanceDraft({ scope, storage: denied, expected: refused, event: { kind: "correction", command: { ...command, label: "corrected" } } })).toEqual({ applied: false, state: { kind: "unavailable" } });
  expect(readIssuanceDraft({ scope, storage })).toEqual(refused);
  const raw = JSON.parse(storage.getItem(issuanceDraftStorageKey(scope))!);
  raw.correction = { ...command, requestKey: "foreign-key" };
  storage.setItem(issuanceDraftStorageKey(scope), JSON.stringify(raw));
  expect(readIssuanceDraft({ scope, storage })).toEqual({ kind: "invalid" });
});

test("duplicated tabs retain one shared command key, independent proposals and no shared cancellation claim", () => {
  const firstStorage = memoryStorage();
  const initial = saved(prepareIssuanceDraft({ scope, storage: firstStorage, command }));
  const secondStorage = memoryStorage();
  secondStorage.setItem(issuanceDraftStorageKey(scope), firstStorage.getItem(issuanceDraftStorageKey(scope))!);
  const dispatched = saved(change({ storage: firstStorage, expected: initial, event: { kind: "dispatch", attemptId: "first-tab" } }));
  const refused = saved(change({ storage: firstStorage, expected: dispatched, event: { kind: "refusal", code: "not_eligible" } }));
  const corrected = saved(change({ storage: firstStorage, expected: refused, event: { kind: "correction", command: { ...command, label: "corrected" } } }));
  const second = saved(readIssuanceDraft({ scope, storage: secondStorage }));
  expect(activeIssuanceCommand(second)).toEqual(initial.command);
  expect(activeIssuanceCommand(corrected).requestKey).toBe(activeIssuanceCommand(second).requestKey);
  expect(corrected.command).toEqual(second.command);
});

function saved(value: ReturnType<typeof readIssuanceDraft>): SavedIssuanceDraft {
  if (value.kind !== "saved") {
    throw new Error("expected saved descriptor");
  }
  return value;
}

function change({ storage, expected, event }: Omit<Parameters<typeof updateIssuanceDraft>[0], "scope">) {
  const result = updateIssuanceDraft({ scope, storage, expected, event });
  expect(result.applied).toBe(true);
  return result.state;
}
