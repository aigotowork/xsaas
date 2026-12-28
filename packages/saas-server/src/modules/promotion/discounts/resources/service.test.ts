/** @aiPurpose Prove durable resource identity, uncertain-write recovery and lease boundaries with a controlled native provider. */
import { expect, test, vi } from "vitest";
import type { DiscountResource, DiscountResourceSnapshot } from "./contracts";
import { normalizeDiscountResourceTerms } from "./policy";
import { START, scope, coupon, command, fixture, snapshot, codeTerms, unwrap } from "./service.fixture.ts";
vi.mock("server-only", () => ({}));

test("prepare persists identity and key without provider creation; create and replays use that receipt", async () => {
  const f = fixture();
  const prepared = unwrap(await f.service.prepare(command));
  expect(prepared.status).toBe("prepared");
  expect(f.creates).toHaveLength(0);
  const created = unwrap(await f.service.create(command));
  expect(created.status).toBe("ready");
  expect(created.operationId).toBe(prepared.operationId);
  expect(f.creates).toEqual([prepared.providerIdempotencyKey]);
  await f.service.create(command);
  expect(f.creates).toHaveLength(1);
  expect(await f.service.prepare({ ...command, terms: { ...coupon, duration: { kind: "forever" } } })).toEqual({ ok: false, error: { code: "request_conflict" } });
});

test("lost successful create response reconciles the same object without creating again", async () => {
  const f = fixture();
  f.state.loseCreateResponse = true;
  const unknown = unwrap(await f.service.create(command));
  expect(unknown.status).toBe("unknown");
  expect(unknown.providerObjectId).toBeNull();
  expect(unknown.firstAttemptAt).toBe(START);
  const recovered = unwrap(await f.service.recover({ operationId: unknown.operationId }));
  expect(recovered.status).toBe("ready");
  expect(f.creates).toEqual([unknown.providerIdempotencyKey]);
});

test("complete absence after a failed request retries only the original provider key", async () => {
  const f = fixture();
  f.state.failBeforeCreate = true;
  const unknown = unwrap(await f.service.create(command));
  f.state.failBeforeCreate = false;
  const recovered = unwrap(await f.service.recover({ operationId: unknown.operationId }));
  expect(recovered.status).toBe("ready");
  expect(f.creates).toEqual([unknown.providerIdempotencyKey, unknown.providerIdempotencyKey]);
});

test("an expired idempotency horizon permits reconciliation but never another create", async () => {
  const f = fixture();
  f.state.failBeforeCreate = true;
  const unknown = unwrap(await f.service.create(command));
  f.state.now += 24 * 60 * 60 * 1000;
  f.state.failBeforeCreate = false;
  const blocked = unwrap(await f.service.recover({ operationId: unknown.operationId }));
  expect(blocked.status).toBe("needs_attention");
  expect(blocked.lastError).toBe("recovery_incomplete");
  expect(f.creates).toHaveLength(1);
  f.remote.set("late-object", snapshot(unknown));
  expect(unwrap(await f.service.recover({ operationId: unknown.operationId })).status).toBe("ready");
  expect(f.creates).toHaveLength(1);
});

test.each([
  { kind: "coupon", offset: -1, retry: true },
  { kind: "coupon", offset: 0, retry: false },
  { kind: "coupon", offset: 1, retry: false },
  { kind: "promotion_code", offset: -1, retry: true },
  { kind: "promotion_code", offset: 0, retry: false },
  { kind: "promotion_code", offset: 1, retry: false },
])("$kind retry at 23 hours plus $offset ms uses the original operation only", async ({ kind, offset, retry }) => {
  const f = fixture();
  const input = kind === "coupon" ? command : { ...command, requestKey: "code-boundary",
    terms: codeTerms(unwrap(await f.service.create(command)).operationId) };
  f.state.failBeforeCreate = true;
  const unknown = unwrap(await f.service.create(input));
  const attemptedKeys = [...f.creates];
  f.state.now = unknown.firstAttemptAt! + 23 * 60 * 60 * 1000 + offset;
  f.state.failBeforeCreate = false;
  const recovered = unwrap(await f.service.recover({ operationId: unknown.operationId }));
  expect(recovered).toMatchObject({ operationId: unknown.operationId, providerIdempotencyKey: unknown.providerIdempotencyKey,
    firstAttemptAt: unknown.firstAttemptAt, status: retry ? "ready" : "needs_attention" });
  expect(f.creates).toEqual(retry ? [...attemptedKeys, unknown.providerIdempotencyKey] : attemptedKeys);
});

test.each([-1, 0, 1])("a persisted provider lease controls takeover at 120 seconds plus %s ms", async (offset) => {
  const f = fixture();
  const prepared = unwrap(await f.service.prepare(command));
  f.rows.set(prepared.operationId, { ...prepared, status: "writing", firstAttemptAt: START,
    leaseToken: "lost-worker", leaseUntil: START + 120_000, version: prepared.version + 1 });
  f.remote.set("committed-provider-object", snapshot(prepared));
  f.state.now = START + 120_000 + offset;
  const result = await f.service.recover({ operationId: prepared.operationId });
  if (offset < 0) {
    expect(result).toEqual({ ok: false, error: { code: "busy" } });
  } else {
    expect(unwrap(result)).toMatchObject({ status: "ready", providerIdempotencyKey: prepared.providerIdempotencyKey, leaseToken: null });
  }
  expect(f.creates).toEqual([]);
});

test.each(["prepared", "unknown", "disable_pending"])("sync observes %s without provider mutations", async (state) => {
  const f = fixture();
  const prepared = unwrap(await f.service.prepare(command));
  if (state !== "prepared") {
    f.rows.set(prepared.operationId, { ...prepared, status: "unknown", firstAttemptAt: START,
      desiredState: state === "disable_pending" ? "disabled" : "enabled" });
  }
  if (state === "disable_pending") {
    f.remote.set("unknown-active-object", snapshot(prepared));
  }
  const synced = unwrap(await f.service.sync({ operationId: prepared.operationId }));
  expect(synced.status).toBe(state === "prepared" ? "prepared" : "unknown");
  expect(f.creates).toEqual([]);
  expect(f.disables).toEqual([]);
});

test("unknown code creation, recovery, lost disable reply and terminal replay retain both resource identities", async () => {
  const f = fixture();
  const parent = unwrap(await f.service.create(command));
  const input = { ...command, requestKey: "code-sequence", terms: codeTerms(parent.operationId) };
  f.state.loseCreateResponse = true;
  const unknown = unwrap(await f.service.create(input));
  expect(unknown.status).toBe("unknown");
  const ready = unwrap(await f.service.recover({ operationId: unknown.operationId }));
  f.state.loseDisableResponse = true;
  expect(unwrap(await f.service.disable({ operationId: ready.operationId })).status).toBe("unknown");
  for (const action of ["sync", "recover", "disable"] as const) {
    const terminal = unwrap(await f.service[action]({ operationId: ready.operationId }));
    expect(terminal).toMatchObject({ status: "disabled", desiredState: "disabled", operationId: ready.operationId,
      providerObjectId: ready.providerObjectId, couponResourceId: parent.operationId });
  }
  expect(unwrap(await f.service.create(input)).status).toBe("disabled");
  expect(f.creates).toEqual([parent.providerIdempotencyKey, ready.providerIdempotencyKey]);
  expect(f.disables).toEqual([ready.providerObjectId]);
  expect(f.remote.get(parent.providerObjectId!)?.active).toBe(true);
});

test.each([
  { failure: { type: "StripeInvalidRequestError" }, status: "needs_attention", code: "provider_rejected" },
  { failure: { type: "StripePermissionError" }, status: "needs_attention", code: "provider_rejected" },
  { failure: { code: "rules_mismatch" }, status: "needs_attention", code: "rules_mismatch" },
  { failure: new Error("connection_lost"), status: "unknown", code: "provider_unavailable" },
])("provider failure $code retains uncertainty separately from rejection", async ({ failure, status, code }) => {
  const f = fixture();
  f.state.createFailure = failure;
  const result = unwrap(await f.service.create(command));
  expect(result).toMatchObject({ status, lastError: code, firstAttemptAt: START, providerObjectId: null, leaseToken: null });
  expect(f.creates).toEqual([result.providerIdempotencyKey]);
});

test("bounded incomplete reconciliation never proves absence or authorizes a retry", async () => {
  const f = fixture();
  const prepared = unwrap(await f.service.prepare(command));
  f.state.complete = false;
  const result = unwrap(await f.service.recover({ operationId: prepared.operationId }));
  expect(result.status).toBe("unknown");
  expect(result.lastError).toBe("recovery_incomplete");
  expect(f.creates).toHaveLength(0);
});

test("duplicate remote identities require attention without creating or selecting one", async () => {
  const f = fixture();
  const prepared = unwrap(await f.service.prepare(command));
  f.remote.set("one", snapshot(prepared));
  f.remote.set("two", { ...snapshot(prepared), objectId: "coupon_other" });
  expect(unwrap(await f.service.recover({ operationId: prepared.operationId })).lastError).toBe("provider_duplicate");
  expect(f.creates).toHaveLength(0);
});

test("account, mode, rule and creation ownership drift each refuse readiness", async () => {
  for (const mutate of [
    (value: DiscountResourceSnapshot) => ({ ...value, scope: { ...scope, accountId: "acct_other" } }),
    (value: DiscountResourceSnapshot) => ({ ...value, scope: { ...scope, mode: "live" as const } }),
    (value: DiscountResourceSnapshot) => ({ ...value, operationId: "unowned" }),
    (value: DiscountResourceSnapshot) => ({ ...value, terms: { ...coupon, productIds: [] } }),
  ]) {
    const f = fixture();
    const ready = unwrap(await f.service.create(command));
    f.remote.set(ready.providerObjectId!, mutate(f.remote.get(ready.providerObjectId!)!));
    const checked = unwrap(await f.service.sync({ operationId: ready.operationId }));
    expect(checked.status).toBe("needs_attention");
    expect(checked.lastError).toBe("rules_mismatch");
  }
});

test("import checks exact rules, retains foreign metadata, and never creates an object", async () => {
  const f = fixture();
  const prepared = unwrap(await f.service.prepare(command));
  f.remote.set("coupon_import", { ...snapshot(prepared), objectId: "coupon_import", operationId: null, revisionId: null });
  const imported = unwrap(await f.service.import({ ...command, requestKey: "import-request", providerObjectId: "coupon_import" }));
  expect(imported.status).toBe("ready");
  expect(imported.specification.source).toBe("import");
  expect(f.creates).toHaveLength(0);
  const missing = unwrap(await f.service.import({ ...command, requestKey: "import-missing", providerObjectId: "coupon_missing" }));
  expect(missing.status).toBe("needs_attention");
  expect(missing.lastError).toBe("not_found");
});

test("code constraints remain distinct and cannot exceed Coupon expiry/redemption limits", async () => {
  const f = fixture();
  const parent = unwrap(await f.service.create({ ...command, terms: { ...coupon, redeemBy: START + 100_000, maxRedemptions: 10 } }));
  const code = codeTerms(parent.operationId);
  expect(await f.service.prepare({ ...command, requestKey: "too-wide", terms: code })).toEqual({ ok: false, error: { code: "invalid_input" } });
  const ready = unwrap(await f.service.create({ ...command, requestKey: "code", terms: { ...code, expiresAt: START + 90_000, maxRedemptions: 5 } }));
  expect(ready.status).toBe("ready");
  expect(ready.specification.couponId).toBe(parent.providerObjectId);
  expect(ready.specification.terms).toMatchObject({ customerId: "cus_allowed", firstTimeTransaction: true, minimumAmountMinor: 2000 });
  f.remote.set(parent.providerObjectId!, { ...f.remote.get(parent.providerObjectId!)!, active: false });
  expect(unwrap(await f.service.sync({ operationId: ready.operationId }))).toMatchObject({
    status: "disabled", lastError: "resource_disabled", operationId: ready.operationId,
    providerObjectId: ready.providerObjectId, specification: ready.specification,
  });
});

test("lost code response is reconciled without replacing the code or its underlying Coupon", async () => {
  const f = fixture();
  const parent = unwrap(await f.service.create(command));
  f.state.loseCreateResponse = true;
  const code = unwrap(await f.service.create({ ...command, requestKey: "code", terms: codeTerms(parent.operationId) }));
  expect(code.status).toBe("unknown");
  const recovered = unwrap(await f.service.recover({ operationId: code.operationId }));
  expect(recovered.status).toBe("ready");
  expect(recovered.specification.couponId).toBe(parent.providerObjectId);
  expect(f.creates).toHaveLength(2);
});

test("disable intent survives a lost successful response and is safe to recover", async () => {
  const f = fixture();
  const ready = unwrap(await f.service.create(command));
  f.state.loseDisableResponse = true;
  const unknown = unwrap(await f.service.disable({ operationId: ready.operationId }));
  expect(unknown.status).toBe("unknown");
  expect(unknown.desiredState).toBe("disabled");
  expect(unwrap(await f.service.recover({ operationId: ready.operationId })).status).toBe("disabled");
  expect(f.disables).toHaveLength(1);
  expect(unwrap(await f.service.create(command)).status).toBe("disabled");
  expect(f.creates).toHaveLength(1);
});

test("corrected Coupon projection recovers persisted mismatch and disable intent on the original operation", async () => {
  const f = fixture();
  const ready = unwrap(await f.service.create(command));
  const incorrect = { ...f.remote.get(ready.providerObjectId!)!, terms: { ...coupon, productIds: [] } };
  f.rows.set(ready.operationId, { ...ready, desiredState: "disabled", status: "needs_attention", lastError: "rules_mismatch", providerSnapshot: incorrect });
  const observed = unwrap(await f.service.sync({ operationId: ready.operationId }));
  expect(observed).toMatchObject({ desiredState: "disabled", status: "unknown", lastError: "recovery_incomplete",
    operationId: ready.operationId, requestKey: ready.requestKey, providerObjectId: ready.providerObjectId,
    providerIdempotencyKey: ready.providerIdempotencyKey, specification: ready.specification });
  expect(f.disables).toEqual([]);
  const recovered = unwrap(await f.service.recover({ operationId: ready.operationId }));
  expect(recovered).toMatchObject({ desiredState: "disabled", status: "disabled", lastError: null,
    operationId: ready.operationId, providerObjectId: ready.providerObjectId, providerIdempotencyKey: ready.providerIdempotencyKey });
  expect(recovered.providerSnapshot?.terms).toEqual(ready.specification.terms);
  expect(unwrap(await f.service.recover({ operationId: ready.operationId })).status).toBe("disabled");
  expect(f.disables).toEqual([ready.providerObjectId]);
  expect(f.creates).toEqual([ready.providerIdempotencyKey]);
});

test("disable intent cannot bypass actual Coupon product or ownership drift", async () => {
  for (const patch of [{ terms: { ...coupon, productIds: [] } }, { scope: { ...scope, accountId: "acct_other" } }, { operationId: "unowned" }]) {
    const f = fixture();
    const ready = unwrap(await f.service.create(command));
    f.remote.set(ready.providerObjectId!, { ...f.remote.get(ready.providerObjectId!)!, ...patch });
    const blocked = unwrap(await f.service.disable({ operationId: ready.operationId }));
    expect(blocked).toMatchObject({ desiredState: "disabled", status: "needs_attention", lastError: "rules_mismatch" });
    expect(f.disables).toEqual([]);
    expect(f.creates).toEqual([ready.providerIdempotencyKey]);
  }
});

test("disable during an in-flight create wins over its stale successful response", async () => {
  const f = fixture();
  let release: (() => void) | undefined;
  let reached: (() => void) | undefined;
  const writing = new Promise<void>((resolve) => { reached = resolve; });
  f.state.beforeCreate = async () => {
    reached!();
    await new Promise<void>((resolve) => { release = resolve; });
  };
  const creating = f.service.create(command);
  await writing;
  const original = [...f.rows.values()][0];
  expect(await f.service.disable({ operationId: original.operationId })).toEqual({ ok: false, error: { code: "busy" } });
  release!();
  expect(unwrap(await creating).desiredState).toBe("disabled");
  f.state.now += 121_000;
  expect(unwrap(await f.service.recover({ operationId: original.operationId })).status).toBe("disabled");
  expect(f.creates).toHaveLength(1);
  expect(f.disables).toHaveLength(1);
});

test("concurrent duplicate create shares one operation and one provider mutation", async () => {
  const f = fixture();
  const results = await Promise.all([f.service.create(command), f.service.create(command)]);
  expect(f.rows.size).toBe(1);
  expect(f.creates).toHaveLength(1);
  expect(results.some((result) => result.ok && result.value.status === "ready")).toBe(true);
});

test("unknown creates cannot be declared remotely disabled from one absent read", async () => {
  const f = fixture();
  f.state.failBeforeCreate = true;
  const unknown = unwrap(await f.service.create(command));
  const disabled = unwrap(await f.service.disable({ operationId: unknown.operationId }));
  expect(disabled.desiredState).toBe("disabled");
  expect(disabled.status).toBe("unknown");
  expect(f.creates).toHaveLength(1);
  const fresh = unwrap(await f.service.prepare({ ...command, requestKey: "never-attempted" }));
  expect(unwrap(await f.service.disable({ operationId: fresh.operationId })).status).toBe("disabled");
});

test("a prepared operation starts its retry horizon at the first write, not preparation", async () => {
  const f = fixture();
  const prepared = unwrap(await f.service.prepare(command));
  f.state.now += 48 * 60 * 60 * 1000;
  const ready = unwrap(await f.service.recover({ operationId: prepared.operationId }));
  expect(ready.status).toBe("ready");
  expect(ready.firstAttemptAt).toBe(f.state.now);
});

test("an unknown code beyond provider retention cannot create a replacement", async () => {
  const f = fixture();
  const parent = unwrap(await f.service.create(command));
  f.state.failBeforeCreate = true;
  const unknown = unwrap(await f.service.create({ ...command, requestKey: "code", terms: codeTerms(parent.operationId) }));
  f.state.now += 24 * 60 * 60 * 1000;
  f.state.failBeforeCreate = false;
  const blocked = unwrap(await f.service.recover({ operationId: unknown.operationId }));
  expect(blocked.status).toBe("needs_attention");
  expect(f.creates).toHaveLength(2);
});

test("local deadline and cap boundaries refuse readiness even if the provider active flag is stale", async () => {
  const f = fixture();
  const ready = unwrap(await f.service.create({ ...command, terms: { ...coupon, redeemBy: START + 1000, maxRedemptions: 3 } }));
  f.state.now += 1000;
  expect(unwrap(await f.service.sync({ operationId: ready.operationId })).status).toBe("disabled");
  f.state.now = START;
  f.remote.set(ready.providerObjectId!, { ...f.remote.get(ready.providerObjectId!)!, timesRedeemed: 3 });
  expect(unwrap(await f.service.sync({ operationId: ready.operationId })).status).toBe("disabled");
});

test("PromotionCode expiry and redemption caps close admission at their exact boundaries", async () => {
  const f = fixture();
  const parent = unwrap(await f.service.create(command));
  const ready = unwrap(await f.service.create({ ...command, requestKey: "code-expiry-boundary", terms: {
    ...codeTerms(parent.operationId), expiresAt: START + 1000, maxRedemptions: 3,
  } }));
  expect(ready.status).toBe("ready");
  if (ready.providerObjectId === null) {
    throw new Error("code_provider_object_missing");
  }
  const snapshot = f.remote.get(ready.providerObjectId);
  if (!snapshot) {
    throw new Error("code_snapshot_missing");
  }
  f.state.now = START + 1000;
  expect(unwrap(await f.service.sync({ operationId: ready.operationId })).status).toBe("disabled");
  f.state.now = START;
  f.remote.set(ready.providerObjectId, { ...snapshot, timesRedeemed: 3 });
  expect(unwrap(await f.service.sync({ operationId: ready.operationId })).status).toBe("disabled");
});

test("P4 lifecycle keeps exhausted child and parent populations separate without recreating their original operations", async () => {
  const f = fixture();
  const parentInput = { ...command, terms: { ...coupon, maxRedemptions: 2 } };
  const parent = unwrap(await f.service.create(parentInput));
  const inputs = ["A", "B", "C"].map((suffix) => ({ ...command, requestKey: `cap-${suffix}`, terms: {
    ...codeTerms(parent.operationId), code: `CAP-${suffix}`, maxRedemptions: 1,
  } }));
  const children: DiscountResource[] = [];
  for (const input of inputs) {
    children.push(unwrap(await f.service.create(input)));
  }
  const [a, b, c] = children;
  f.remote.set(a.providerObjectId!, { ...f.remote.get(a.providerObjectId!)!, timesRedeemed: 1 });
  f.remote.set(parent.providerObjectId!, { ...f.remote.get(parent.providerObjectId!)!, timesRedeemed: 1 });
  expect(unwrap(await f.service.sync({ operationId: a.operationId }))).toMatchObject({ status: "disabled", desiredState: "enabled" });
  expect(unwrap(await f.service.sync({ operationId: b.operationId }))).toMatchObject({ status: "ready", providerSnapshot: { timesRedeemed: 0 } });
  expect(unwrap(await f.service.sync({ operationId: parent.operationId }))).toMatchObject({ status: "ready", providerSnapshot: { timesRedeemed: 1 } });
  f.remote.set(b.providerObjectId!, { ...f.remote.get(b.providerObjectId!)!, timesRedeemed: 1 });
  f.remote.set(parent.providerObjectId!, { ...f.remote.get(parent.providerObjectId!)!, timesRedeemed: 2 });
  expect(unwrap(await f.service.sync({ operationId: parent.operationId }))).toMatchObject({ status: "disabled", providerSnapshot: { timesRedeemed: 2 } });
  expect(unwrap(await f.service.sync({ operationId: c.operationId }))).toMatchObject({ status: "disabled", providerSnapshot: { timesRedeemed: 0 } });
  for (const [index, input] of inputs.entries()) {
    const original = children[index];
    for (const result of [await f.service.create(input), await f.service.recover({ operationId: original.operationId })]) {
      expect(unwrap(result)).toMatchObject({ operationId: original.operationId, requestKey: original.requestKey,
        providerIdempotencyKey: original.providerIdempotencyKey, providerObjectId: original.providerObjectId,
        couponResourceId: parent.operationId, specification: { couponId: parent.providerObjectId }, status: "disabled" });
    }
  }
  expect(unwrap(await f.service.create(parentInput))).toMatchObject({ operationId: parent.operationId,
    providerObjectId: parent.providerObjectId, providerIdempotencyKey: parent.providerIdempotencyKey, status: "disabled" });
  expect(f.creates).toEqual([parent, ...children].map((resource) => resource.providerIdempotencyKey));
  expect(f.disables).toEqual([]);
});

test.each([0, 1])("P4 expired child plus %s ms keeps original lifecycle identity while the parent is usable", async (offset) => {
  const f = fixture();
  const parent = unwrap(await f.service.create({ ...command, terms: { ...coupon, maxRedemptions: 2, redeemBy: START + 30_000 } }));
  const input = { ...command, requestKey: "expiry-original", terms: {
    ...codeTerms(parent.operationId), expiresAt: START + 10_000, maxRedemptions: 1,
  } };
  const child = unwrap(await f.service.create(input));
  f.state.now = START + 9999;
  expect(unwrap(await f.service.sync({ operationId: child.operationId })).status).toBe("ready");
  f.state.now = START + 10_000 + offset;
  expect(unwrap(await f.service.sync({ operationId: parent.operationId }))).toMatchObject({ status: "ready", providerSnapshot: { timesRedeemed: 0 } });
  for (const result of [await f.service.sync({ operationId: child.operationId }), await f.service.create(input),
    await f.service.recover({ operationId: child.operationId })]) {
    expect(unwrap(result)).toMatchObject({ status: "disabled", desiredState: "enabled", operationId: child.operationId,
      requestKey: child.requestKey, providerObjectId: child.providerObjectId, providerIdempotencyKey: child.providerIdempotencyKey,
      providerSnapshot: { active: true, timesRedeemed: 0, terms: { expiresAt: START + 10_000 } } });
  }
  expect(f.creates).toEqual([parent.providerIdempotencyKey, child.providerIdempotencyKey]);
  expect(f.disables).toEqual([]);
});

test.each(["cap", "expiry", "disabled_intent"] as const)("P4 exact owned child cleanup remains possible when its parent is unavailable by %s", async (reason) => {
  const f = fixture();
  const parent = unwrap(await f.service.create({ ...command, terms: { ...coupon, maxRedemptions: 2, redeemBy: START + 10_000 } }));
  const child = unwrap(await f.service.create({ ...command, requestKey: "cleanup-child", terms: {
    ...codeTerms(parent.operationId), maxRedemptions: 1, expiresAt: START + 10_000,
  } }));
  if (reason === "cap") {
    f.remote.set(parent.providerObjectId!, { ...f.remote.get(parent.providerObjectId!)!, timesRedeemed: 2 });
  } else if (reason === "expiry") {
    f.state.now = START + 10_000;
  } else {
    f.rows.set(parent.operationId, { ...f.rows.get(parent.operationId)!, desiredState: "disabled" });
  }
  expect(unwrap(await f.service.disable({ operationId: child.operationId }))).toMatchObject({ status: "disabled", desiredState: "disabled",
    operationId: child.operationId, providerObjectId: child.providerObjectId, providerIdempotencyKey: child.providerIdempotencyKey });
  expect(unwrap(await f.service.recover({ operationId: child.operationId })).status).toBe("disabled");
  expect(f.disables).toEqual([child.providerObjectId]);
  expect(f.creates).toEqual([parent.providerIdempotencyKey, child.providerIdempotencyKey]);
});

test.each(["sync", "disable"] as const)("P4 foreign child %s proof refuses before any unavailable-parent lookup", async (action) => {
  const f = fixture();
  const parent = unwrap(await f.service.create(command));
  const child = unwrap(await f.service.create({ ...command, requestKey: "foreign-child", terms: codeTerms(parent.operationId) }));
  f.remote.set(child.providerObjectId!, { ...f.remote.get(child.providerObjectId!)!, operationId: "foreign-child-owner" });
  const parentStoreRead = vi.spyOn(f.store, "get");
  const providerRead = vi.spyOn(f.provider, "retrieve").mockImplementation(async ({ kind, objectId }) => {
    if (kind === "coupon") {
      throw new Error("parent_provider_unavailable");
    }
    return structuredClone(f.remote.get(objectId) ?? null);
  });
  expect(unwrap(await f.service[action]({ operationId: child.operationId }))).toMatchObject({
    status: "needs_attention", lastError: "rules_mismatch", operationId: child.operationId, providerObjectId: child.providerObjectId,
  });
  expect(parentStoreRead.mock.calls.some(([input]) => input.operationId === parent.operationId)).toBe(false);
  expect(providerRead.mock.calls).toEqual([[{ kind: "promotion_code", objectId: child.providerObjectId }]]);
  expect(f.creates).toEqual([parent.providerIdempotencyKey, child.providerIdempotencyKey]);
  expect(f.disables).toEqual([]);
});

test.each(["cap", "expiry", "disabled_intent"] as const)("P4 prepared child cannot create after its parent becomes unavailable by %s", async (reason) => {
  const f = fixture();
  const parent = unwrap(await f.service.create({ ...command, terms: { ...coupon, maxRedemptions: 2, redeemBy: START + 10_000 } }));
  const child = unwrap(await f.service.prepare({ ...command, requestKey: "prepared-child", terms: {
    ...codeTerms(parent.operationId), maxRedemptions: 1, expiresAt: START + 10_000,
  } }));
  if (reason === "cap") {
    f.remote.set(parent.providerObjectId!, { ...f.remote.get(parent.providerObjectId!)!, timesRedeemed: 2 });
  } else if (reason === "expiry") {
    f.state.now = START + 10_000;
  } else {
    f.rows.set(parent.operationId, { ...f.rows.get(parent.operationId)!, desiredState: "disabled" });
  }
  expect(unwrap(await f.service.recover({ operationId: child.operationId }))).toMatchObject({
    status: "needs_attention", lastError: "coupon_not_ready", operationId: child.operationId,
    providerObjectId: null, providerIdempotencyKey: child.providerIdempotencyKey, firstAttemptAt: null,
  });
  expect(f.creates).toEqual([parent.providerIdempotencyKey]);
  expect(f.disables).toEqual([]);
});

test.each(["missing", "identity", "rules"] as const)("P4 parent %s proof failure refuses child cleanup without a provider mutation", async (reason) => {
  const f = fixture();
  const parent = unwrap(await f.service.create(command));
  const child = unwrap(await f.service.create({ ...command, requestKey: "cleanup-proof", terms: codeTerms(parent.operationId) }));
  const observed = f.remote.get(parent.providerObjectId!)!;
  if (reason === "missing") {
    f.remote.delete(parent.providerObjectId!);
  } else if (reason === "identity") {
    f.remote.set(parent.providerObjectId!, { ...observed, operationId: "foreign-parent" });
  } else {
    f.remote.set(parent.providerObjectId!, { ...observed, terms: { ...coupon, maxRedemptions: 2 } });
  }
  expect(unwrap(await f.service.disable({ operationId: child.operationId }))).toMatchObject({
    status: "needs_attention", desiredState: "disabled", lastError: "rules_mismatch", providerObjectId: child.providerObjectId,
  });
  expect(f.disables).toEqual([]);
  expect(f.creates).toHaveLength(2);
});

test("supported rules canonicalize product/code/currency but reject unsafe integers and precision", () => {
  expect(normalizeDiscountResourceTerms({ ...coupon, productIds: ["prod_b", "prod_a", "prod_b"] })).toMatchObject({ productIds: ["prod_a", "prod_b"] });
  expect(normalizeDiscountResourceTerms({ ...coupon, discount: { kind: "percent", basisPoints: 25.5 } })).toBeNull();
  expect(normalizeDiscountResourceTerms({ ...coupon, discount: { kind: "amount", amountMinor: Number.MAX_SAFE_INTEGER + 1, currency: "usd" } })).toBeNull();
  expect(normalizeDiscountResourceTerms({ ...coupon, redeemBy: START + 1 })).toBeNull();
  expect(normalizeDiscountResourceTerms({ ...codeTerms("coupon-local"), minimumAmountCurrency: null })).toBeNull();
});
