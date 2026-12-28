/** @aiPurpose Compose one bootstrap, immutable native setup and original staff recovery without repeating a write. */
import type { SandboxCheckoutRecoveryOriginal, SandboxCheckoutSetupResult } from "../contracts";
import { CHECKOUT_RECOVERY_SANDBOX_ACCOUNT_ID } from "../authority.ts";

/** Native Checkout requires complete provider configuration even for this unpaid Session. */
export function selectCheckoutProviderEnvironment({ credentials }: { credentials: Record<string, string | undefined> }) {
  const secretKey = credentials.STRIPE_SECRET_KEY;
  const publishableKey = credentials.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY;
  const webhookSecret = credentials.STRIPE_WEBHOOK_SECRET;
  if (!secretKey?.startsWith("sk_test_") || !publishableKey?.startsWith("pk_test_")) {
    throw new Error("checkout_execution:test_credentials_required");
  }
  if (!webhookSecret?.startsWith("whsec_")) {
    throw new Error("checkout_execution:webhook_configuration_required");
  }
  return { STRIPE_SECRET_KEY: secretKey, NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: publishableKey,
    STRIPE_WEBHOOK_SECRET: webhookSecret, STRIPE_ACCOUNT_ID: CHECKOUT_RECOVERY_SANDBOX_ACCOUNT_ID, STRIPE_MODE: "test" };
}

export interface CheckoutBootstrapReceipt {
  schemaVersion: 1; runId: string; baseUrl: string;
  staff: { userId: string; workspaceId: string; email: string };
  buyer: { userId: string; workspaceId: string; email: string };
  emptyWorkspace: true;
}
interface CheckoutExecutionFailure { stage: string; code: string }
interface CheckoutExecutionResult {
  status: "passed" | "failed"; primary: CheckoutExecutionFailure | null;
  cleanupFailures: CheckoutExecutionFailure[]; original: SandboxCheckoutRecoveryOriginal | null;
}
export interface CheckoutExecutionPorts {
  bootstrap: () => Promise<CheckoutBootstrapReceipt>;
  bind: (receipt: CheckoutBootstrapReceipt) => Promise<void>;
  start: () => Promise<void>;
  setup: (kind: "prepare" | "read") => Promise<SandboxCheckoutSetupResult>;
  journey: (original: SandboxCheckoutRecoveryOriginal) => Promise<unknown>;
  cleanup: (original: SandboxCheckoutRecoveryOriginal | null) => Promise<unknown>;
  reread: (original: SandboxCheckoutRecoveryOriginal | null) => Promise<unknown>;
  stop: () => Promise<void>;
  dispose: () => Promise<void>;
  retain: (input: { name: string; value: unknown }) => Promise<void>;
}

/** @aiPurpose Preserve every observed original and primary failure across finite cleanup. @aiUsage Ports own effects; setup loss allows one read of the same immutable authority, never another prepare. */
export async function executeCheckoutRecovery(ports: CheckoutExecutionPorts): Promise<CheckoutExecutionResult> {
  const result: CheckoutExecutionResult = { status: "failed", primary: null, cleanupFailures: [], original: null };
  let stage = "bootstrap";
  let started = false;
  try {
    const receipt = await ports.bootstrap();
    await ports.retain({ name: "bootstrap", value: receipt });
    stage = "bind_after_bootstrap_stop";
    await ports.bind(receipt);
    stage = "wrapper_start_same_d1";
    started = true;
    await ports.start();
    stage = "original_setup";
    let setup: SandboxCheckoutSetupResult;
    try {
      setup = await ports.setup("prepare");
    } catch {
      await ports.retain({ name: "setup-prepare-unknown", value: { status: "unknown", reason: "transport_lost", absenceProved: false } });
      setup = await ports.setup("read");
    }
    // Keep the descriptor in memory before file I/O, including unknown with an observed Session.
    result.original = setup.original;
    await ports.retain({ name: "setup", value: setup });
    if (setup.status !== "ready" || !setup.original || setup.reason !== "original_unlinked") {
      throw new Error("checkout_execution:setup_not_ready");
    }
    stage = "staff_original_journey";
    const journey = await ports.journey(setup.original);
    await ports.retain({ name: "staff-journey", value: journey });
    result.status = "passed";
  } catch (error) {
    result.primary = failure({ stage, error });
  } finally {
    async function finish({ name, action }: { name: string; action: () => Promise<unknown> }) {
      try {
        const value = await action();
        await ports.retain({ name, value });
        return true;
      } catch (error) {
        result.cleanupFailures.push(failure({ stage: name, error }));
        return false;
      }
    }
    await finish({ name: "primary", action: () => Promise.resolve(result.primary) });
    if (started) {
      if (!result.original) {
        await finish({ name: "setup-cleanup-read", action: async () => {
          const saved = await ports.setup("read");
          result.original = saved.original;
          return saved;
        } });
      }
      await finish({ name: "native-cleanup", action: () => ports.cleanup(result.original) });
      await finish({ name: "original-provider-reread", action: () => ports.reread(result.original) });
    }
    const stopped = await finish({ name: "owned-process-stop", action: ports.stop });
    if (stopped) {
      await finish({ name: "owned-output-cleanup", action: ports.dispose });
    }
    if (result.cleanupFailures.length > 0) {
      result.status = "failed";
    }
    await finish({ name: "result", action: () => Promise.resolve({ ...result }) });
    if (result.cleanupFailures.length > 0) {
      result.status = "failed";
    }
  }
  return result;
}

function failure({ stage, error }: { stage: string; error: unknown }): CheckoutExecutionFailure {
  // Raw process/provider errors can contain credentials; only our finite codes cross this boundary.
  return { stage, code: error instanceof Error && /^checkout_execution:[a-z_]+$/.test(error.message)
    ? error.message : "checkout_execution:operation_failed" };
}

/** @aiPurpose Retain JSON for successful void effects as well as structured outcomes. */
export function serializeCheckoutReceipt({ value, secrets }: { value: unknown; secrets: readonly string[] }): string {
  return sanitizeCheckoutOutput({ output: JSON.stringify(value ?? null, null, 2), secrets });
}

/** @aiPurpose Scrub private runtime/capability values from complete captured output. @aiUsage Buffer chunks before calling so a credential split across chunks cannot escape. */
export function sanitizeCheckoutOutput({ output, secrets }: { output: string; secrets: readonly string[] }): string {
  let safe = output;
  for (const secret of secrets) {
    if (secret) {
      safe = safe.replaceAll(secret, "[redacted]");
    }
  }
  return safe.replace(/\b(?:sk|pk)_test_[A-Za-z0-9_]+\b|\bwhsec_[A-Za-z0-9_]+\b/g, "[redacted]");
}
