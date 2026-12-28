/** @aiPurpose Check original-command lifecycle ordering and outcome retention under controlled failure boundaries. */
import { expect, test } from "vitest";
import { executeCheckoutRecovery, sanitizeCheckoutOutput, serializeCheckoutReceipt, selectCheckoutProviderEnvironment, type CheckoutExecutionPorts } from "./lifecycle";
import type { SandboxCheckoutRecoveryOriginal, SandboxCheckoutSetupResult } from "../contracts";
import { resolveConfig } from "@xsaas/app/config/resolve.ts";
import { selectRuntimeFeatures } from "@xsaas/app/config/features/selector.ts";
import { CHECKOUT_RECOVERY_SANDBOX_ACCOUNT_ID } from "../authority.ts";

const credentials = { STRIPE_SECRET_KEY: "sk_test_isolated_fixture", NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: "pk_test_isolated_fixture",
  STRIPE_WEBHOOK_SECRET: "whsec_isolated_fixture" };

test("existing provider credentials produce native Checkout readiness without bypassing missing webhook configuration", () => {
  const config = resolveConfig({ environment: selectCheckoutProviderEnvironment({ credentials }) });
  expect(config.billing).toMatchObject({ accountId: CHECKOUT_RECOVERY_SANDBOX_ACCOUNT_ID, mode: "test", scopeValid: true });
  expect(selectRuntimeFeatures({ config, overrides: [] }).billingCheckout).toMatchObject({ requested: true, configured: true, enabled: true });
  const missingWebhook = { ...credentials, STRIPE_WEBHOOK_SECRET: "" };
  const incomplete = resolveConfig({ environment: missingWebhook });
  expect(selectRuntimeFeatures({ config: incomplete, overrides: [] }).billingCheckout).toMatchObject({ requested: true, configured: false, enabled: false });
  expect(() => selectCheckoutProviderEnvironment({ credentials: missingWebhook })).toThrow("webhook_configuration_required");
});

test.each(["STRIPE_SECRET_KEY", "NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY"])("live or absent %s refuses execution before creating outputs", (key) => {
  for (const value of ["", key === "STRIPE_SECRET_KEY" ? "sk_live_fixture" : "pk_live_fixture"]) {
    expect(() => selectCheckoutProviderEnvironment({ credentials: { ...credentials, [key]: value } })).toThrow("test_credentials_required");
  }
});

const original: SandboxCheckoutRecoveryOriginal = { purchaseId: "purchase", target: { workspaceId: "workspace" },
  sessionId: "cs_test_original", admissionId: "admission", customerId: "cus_original", actorId: "buyer", workspaceId: "workspace", requestKey: "buyer-key" };
const ready: SandboxCheckoutSetupResult = { status: "ready", original, purchaseId: "purchase", reason: "original_unlinked" };

function fixture() {
  const events: string[] = [];
  const retained = new Map<string, unknown>();
  const ports: CheckoutExecutionPorts = {
    async bootstrap() {
      events.push("bootstrap_reset_build_signin_stop");
      return { schemaVersion: 1, runId: "run", baseUrl: "http://127.0.0.1:1234", emptyWorkspace: true,
        staff: { userId: "staff", workspaceId: "staff-workspace", email: "staff@example.invalid" },
        buyer: { userId: "buyer", workspaceId: "workspace", email: "buyer@example.invalid" } };
    },
    async bind(receipt) { events.push("bind:" + receipt.buyer.userId); },
    async start() { events.push("start_same_d1"); },
    async setup(kind) { events.push("setup:" + kind); return ready; },
    async journey(value) { events.push("journey:" + value.sessionId); return { staffKey: "distinct-staff-key", session: value.sessionId }; },
    async cleanup(value) { events.push("cleanup:" + value?.sessionId); return { status: "expired", sessionId: value?.sessionId }; },
    async reread(value) { events.push("get_only:" + value?.sessionId); return { status: "expired", sessionId: value?.sessionId }; },
    async stop() { events.push("stop_owned"); },
    async dispose() { events.push("remove_owned_preserve_d1"); },
    async retain({ name, value }) { events.push("retain:" + name); retained.set(name, structuredClone(value)); },
  };
  return { ports, events, retained };
}

test("normal bootstrap is completed before identity binding; cleanup GET precedes stop/output disposal", async () => {
  const f = fixture();
  const result = await executeCheckoutRecovery(f.ports);
  expect(result.status).toBe("passed");
  expect(f.events.filter((value) => !value.startsWith("retain:"))).toEqual([
    "bootstrap_reset_build_signin_stop", "bind:buyer", "start_same_d1", "setup:prepare", "journey:cs_test_original",
    "cleanup:cs_test_original", "get_only:cs_test_original", "stop_owned", "remove_owned_preserve_d1",
  ]);
  expect(f.retained.get("setup")).toEqual(ready);
  expect(f.retained.get("staff-journey")).toEqual({ staffKey: "distinct-staff-key", session: original.sessionId });
});

test("native JSON receipts retain successful void stop/disposal and null primary without inventing cleanup failures", async () => {
  const f = fixture();
  f.ports.retain = async ({ name, value }) => {
    f.retained.set(name, JSON.parse(serializeCheckoutReceipt({ value, secrets: ["distinct-staff-key"] })));
  };
  const result = await executeCheckoutRecovery(f.ports);
  expect(result.status).toBe("passed");
  expect(result.cleanupFailures).toEqual([]);
  expect(f.retained.get("owned-process-stop")).toBeNull();
  expect(f.retained.get("owned-output-cleanup")).toBeNull();
  expect(f.retained.get("primary")).toBeNull();
  expect(f.retained.get("staff-journey")).toEqual({ staffKey: "[redacted]", session: original.sessionId });
  expect(f.events).toContain("remove_owned_preserve_d1");
});

test("lost setup reply issues only same-authority read, never another prepare or bootstrap reset", async () => {
  const f = fixture();
  f.ports.setup = async (kind) => {
    f.events.push("setup:" + kind);
    if (kind === "prepare") {
      throw new Error("socket_lost");
    }
    return ready;
  };
  expect((await executeCheckoutRecovery(f.ports)).status).toBe("passed");
  expect(f.events.filter((value) => value.startsWith("setup:"))).toEqual(["setup:prepare", "setup:read"]);
  expect(f.retained.get("setup-prepare-unknown")).toMatchObject({ status: "unknown", absenceProved: false });
});

test.each(["unknown", "linked", "refused"] as const)("%s original is retained before refusal to enter staff journey", async (status) => {
  const f = fixture();
  f.ports.setup = async () => ({ ...ready, status });
  const result = await executeCheckoutRecovery(f.ports);
  expect(result.status).toBe("failed");
  expect(result.original).toEqual(original);
  expect(f.events).not.toContain("journey:cs_test_original");
  expect(f.events).toContain("cleanup:cs_test_original");
  expect(f.retained.get("setup")).toMatchObject({ status, original });
});

test("failed descriptor persistence still cleans the exact in-memory Session", async () => {
  const f = fixture();
  const retain = f.ports.retain;
  f.ports.retain = async (input) => {
    if (input.name === "setup") {
      throw new Error("disk_full");
    }
    await retain(input);
  };
  const result = await executeCheckoutRecovery(f.ports);
  expect(result.primary?.stage).toBe("original_setup");
  expect(result.original).toEqual(original);
  expect(f.events).toContain("cleanup:cs_test_original");
});

test("unknown without Session stays unknown, cleanup read can retain only that same authority's original", async () => {
  const f = fixture();
  let reads = 0;
  f.ports.setup = async (kind) => {
    f.events.push("setup:" + kind);
    if (kind === "prepare") {
      return { status: "unknown", original: null, purchaseId: "purchase", reason: "no_observed_session" };
    }
    reads++;
    return ready;
  };
  const result = await executeCheckoutRecovery(f.ports);
  expect(result.status).toBe("failed");
  expect(reads).toBe(1);
  expect(result.original).toEqual(original);
  expect(f.retained.get("setup")).toMatchObject({ original: null, status: "unknown" });
  expect(f.retained.get("setup-cleanup-read")).toEqual(ready);
  expect(f.events).not.toContain("journey:cs_test_original");
});

test("primary failure and multiple cleanup failures remain separate; successful stop permits disposal", async () => {
  const f = fixture();
  f.ports.journey = async () => { throw new Error("private provider sk_test_NEVERLOG"); };
  f.ports.cleanup = async () => { throw new Error("cleanup_lost"); };
  f.ports.reread = async () => { throw new Error("reread_lost"); };
  const result = await executeCheckoutRecovery(f.ports);
  expect(result.primary).toEqual({ stage: "staff_original_journey", code: "checkout_execution:operation_failed" });
  expect(result.cleanupFailures.map((value) => value.stage)).toEqual(["native-cleanup", "original-provider-reread"]);
  expect(f.events).toContain("remove_owned_preserve_d1");
  expect(JSON.stringify([...f.retained])).not.toContain("NEVERLOG");
});

test.each(["owned_preview_still_listening", "bootstrap_process_ownership"])("%s stop refusal preserves outputs and every failure", async (code) => {
  const f = fixture();
  f.ports.journey = async () => { throw new Error("checkout_execution:journey_failed"); };
  f.ports.cleanup = async () => { throw new Error("checkout_execution:native_cleanup_failed"); };
  f.ports.reread = async () => { throw new Error("checkout_execution:provider_reread_failed"); };
  f.ports.stop = async () => {
    f.events.push("stop_owned");
    throw new Error("checkout_execution:" + code);
  };
  const result = await executeCheckoutRecovery(f.ports);
  expect(f.events).not.toContain("remove_owned_preserve_d1");
  expect(f.events.filter((value) => value === "stop_owned")).toHaveLength(1);
  expect(result).toEqual({
    status: "failed",
    primary: { stage: "staff_original_journey", code: "checkout_execution:journey_failed" },
    original,
    cleanupFailures: [
      { stage: "native-cleanup", code: "checkout_execution:native_cleanup_failed" },
      { stage: "original-provider-reread", code: "checkout_execution:provider_reread_failed" },
      { stage: "owned-process-stop", code: "checkout_execution:" + code },
    ],
  });
  expect(f.retained.get("primary")).toEqual(result.primary);
  expect(f.retained.get("result")).toEqual(result);
  expect(f.retained.has("owned-output-cleanup")).toBe(false);
});

test("unretained stop completion preserves outputs and reports failure", async () => {
  const f = fixture();
  const retain = f.ports.retain;
  f.ports.retain = async (input) => {
    if (input.name === "owned-process-stop") {
      throw new Error("checkout_execution:stop_receipt_failed");
    }
    await retain(input);
  };
  const result = await executeCheckoutRecovery(f.ports);
  expect(f.events).toContain("stop_owned");
  expect(f.events).not.toContain("remove_owned_preserve_d1");
  expect(result.status).toBe("failed");
  expect(result.primary).toBeNull();
  expect(result.cleanupFailures).toEqual([
    { stage: "owned-process-stop", code: "checkout_execution:stop_receipt_failed" },
  ]);
  expect(f.retained.get("result")).toEqual(result);
});

test("failed bootstrap never binds authority or dispatches setup; still releases owned outputs", async () => {
  const f = fixture();
  f.ports.bootstrap = async () => { throw new Error("bootstrap_failed"); };
  const result = await executeCheckoutRecovery(f.ports);
  expect(result.primary?.stage).toBe("bootstrap");
  expect(f.events.filter((value) => !value.startsWith("retain:"))).toEqual(["stop_owned", "remove_owned_preserve_d1"]);
});

test("split credential output and private capability are scrubbed before retention", () => {
  const capability = "private-capability-value";
  const chunks = ["sk_test_", "sensitive pk_test_public whsec_hook ", capability];
  const safe = sanitizeCheckoutOutput({ output: chunks.join(""), secrets: [capability] });
  expect(safe).toBe("[redacted] [redacted] [redacted] [redacted]");
});
