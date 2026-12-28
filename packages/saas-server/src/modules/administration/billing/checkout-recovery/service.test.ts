import { createTestAdminBillingDependencies } from "@xsaas/app/tests/fixtures/billing-runtime.ts";
/** @aiPurpose Exercise live staff, strict input and exact target boundaries around native recovery. */
import { beforeEach, expect, test, vi } from "vitest";

const ports = vi.hoisted(() => ({
  session: vi.fn(), live: vi.fn(), target: vi.fn(), read: vi.fn(), inspect: vi.fn(), recover: vi.fn(),
  order: [] as string[],
}));
vi.mock("server-only", () => ({}));
vi.mock("../workspaces", () => ({ requireAdminBillingTarget: ports.target }));
vi.mock("@xsaas/saas-server/modules/billing/commerce/index.ts", () => ({
  getCheckoutRecovery: ports.read, inspectCheckoutRecovery: ports.inspect, recoverCheckoutLink: ports.recover,
}));
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { checkoutLinkRecoverySchema } from "@xsaas/saas-server/modules/billing/schemas/billing-checkout-recovery.ts";
import { readAdminCheckoutRecovery, inspectAdminCheckoutRecovery, recoverAdminCheckoutLink } from "./service";

const lookup = { purchaseId: "purchase-original", target: { workspaceId: "workspace", resource: { kind: "project", id: "project" } } };
const command = { ...lookup, sessionId: "cs_original", requestKey: "Exact Key ", reason: "  Original recovery  " };
const operations = [
  { name: "local read", invoke: () => readAdminCheckoutRecovery({ dependencies, input: lookup }), domain: ports.read },
  { name: "explicit inspection", invoke: () => inspectAdminCheckoutRecovery({ dependencies, input: { ...lookup, sessionId: "cs_original" } }), domain: ports.inspect },
  { name: "recovery or original replay", invoke: () => recoverAdminCheckoutLink({ dependencies, input: command }), domain: ports.recover },
];

beforeEach(() => {
  vi.resetAllMocks();
  ports.order.length = 0;
  ports.session.mockImplementation(async () => { ports.order.push("session"); return { userId: "current-staff" }; });
  ports.live.mockImplementation(async () => { ports.order.push("live"); return true; });
  ports.target.mockImplementation(async () => { ports.order.push("target"); return lookup.target; });
  for (const operation of operations) {
    operation.domain.mockImplementation(async () => { ports.order.push("native"); return null; });
  }
});

test.each(operations)("$name refuses a demoted live user before target/domain IO", async ({ invoke }) => {
  ports.live.mockResolvedValue(false);
  await expect(invoke()).rejects.toMatchObject({ code: "FORBIDDEN" });
  expect(ports.live).toHaveBeenCalledWith({ userId: "current-staff" });
  expect(ports.target).not.toHaveBeenCalled();
  expect(ports.read).not.toHaveBeenCalled();
  expect(ports.inspect).not.toHaveBeenCalled();
  expect(ports.recover).not.toHaveBeenCalled();
});

test.each(operations)("$name checks the exact resource target after live staff and before native IO", async ({ invoke, domain }) => {
  await invoke();
  expect(ports.order).toEqual(["session", "live", "target", "native"]);
  expect(ports.target).toHaveBeenCalledWith({ dependencies, input: lookup.target });
  expect(domain).toHaveBeenCalledTimes(1);
});

test.each(operations)("$name refuses a removed target before native/provider work", async ({ invoke, domain }) => {
  ports.target.mockRejectedValue(new ActionError("FORBIDDEN", { key: "Client.Errors.notAuthorized" }));
  await expect(invoke()).rejects.toMatchObject({ code: "FORBIDDEN" });
  expect(domain).not.toHaveBeenCalled();
});

test("local read passes the exact scoped lookup once and never invokes inspect or recover", async () => {
  ports.read.mockResolvedValue(null);
  expect(await readAdminCheckoutRecovery({ dependencies, input: lookup })).toBeNull();
  expect(ports.read).toHaveBeenCalledWith({ input: lookup, runtime: dependencies.runtime });
  expect(ports.inspect).not.toHaveBeenCalled();
  expect(ports.recover).not.toHaveBeenCalled();
});

test("inspection passes only the bounded hint and preserves an unconfirmed native resolution", async () => {
  const result = { resolution: "no_match_in_population", sessionId: null, candidates: [] };
  ports.inspect.mockResolvedValue(result);
  expect(await inspectAdminCheckoutRecovery({ dependencies, input: { ...lookup, sessionId: "cs_original" } })).toBe(result);
  expect(ports.inspect).toHaveBeenCalledWith({ input: { ...lookup, sessionId: "cs_original" }, runtime: dependencies.runtime });
  expect(ports.recover).not.toHaveBeenCalled();
});

test("recovery derives actor from current staff and sends one normalized original body", async () => {
  const receipt = { purchaseId: lookup.purchaseId, sessionId: "cs_original", admissionId: "admission", requestKey: command.requestKey, replayed: true };
  ports.recover.mockResolvedValue(receipt);
  expect(await recoverAdminCheckoutLink({ dependencies, input: command })).toBe(receipt);
  expect(ports.recover).toHaveBeenCalledWith({ input: { ...command, reason: "Original recovery" }, actorId: "current-staff", runtime: dependencies.runtime });
  expect(ports.read).not.toHaveBeenCalled();
  expect(ports.inspect).not.toHaveBeenCalled();
});

test.each(["actorId", "runtime", "provider", "proof"])("rejects browser-supplied %s rather than stripping authority", async (field) => {
  await expect(recoverAdminCheckoutLink({ dependencies, input: { ...command, [field]: "forged" } })).rejects.toThrow();
  expect(ports.target).not.toHaveBeenCalled();
  expect(ports.recover).not.toHaveBeenCalled();
});

test("strict lookup and inspection deny extra provider authority before native reads", async () => {
  await expect(readAdminCheckoutRecovery({ dependencies, input: { ...lookup, runtime: {} } as typeof lookup })).rejects.toThrow();
  await expect(inspectAdminCheckoutRecovery({ dependencies, input: { ...lookup, provider: {} } as typeof lookup })).rejects.toThrow();
  expect(ports.read).not.toHaveBeenCalled();
  expect(ports.inspect).not.toHaveBeenCalled();
});

test("native same-key conflict retains its stable machine code with localized staff copy", async () => {
  ports.recover.mockRejectedValue(new ActionError("billing_request_conflict", "checkout_recovery_request_conflict"));
  await expect(recoverAdminCheckoutLink({ dependencies, input: command })).rejects.toMatchObject({ code: "billing_request_conflict" });
});

test("all command terms are finite, reason canonicalizes and identity case/spaces do not silently change", () => {
  const parsed = checkoutLinkRecoverySchema.parse(command);
  expect(parsed.requestKey).toBe("Exact Key ");
  expect(parsed.reason).toBe("Original recovery");
  for (const field of ["purchaseId", "sessionId", "requestKey", "reason"] as const) {
    expect(checkoutLinkRecoverySchema.safeParse({ ...command, [field]: "x".repeat(20_000) }).success).toBe(false);
    expect(checkoutLinkRecoverySchema.safeParse({ ...command, [field]: "" }).success).toBe(false);
  }
});


test.each(operations)("$name localizes native refusals while preserving machine code", async ({ invoke, domain }) => {
  domain.mockRejectedValue(new ActionError("billing_request_conflict", "checkout_original_request_mismatch"));
  await expect(invoke()).rejects.toMatchObject({ code: "billing_request_conflict", messageKey: "Client.Admin.Billing.CommerceConsole.checkoutRecoveryFailure" });
});

const dependencies = createTestAdminBillingDependencies({ requireAdmin: async () => {
  const session = await ports.session();
  if (!await ports.live({ userId: session.userId })) {
    throw new ActionError("FORBIDDEN", { key: "Client.Errors.notAuthorized" });
  }
  return { actorId: session.userId };
} });
