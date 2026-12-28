/** @aiPurpose Dispatch a finite local fixture envelope only from a separately generated Sandbox entry. */
import type Stripe from "stripe";
import { CHECKOUT_RECOVERY_SETUP_PATH, readCheckoutSetupEnvelope } from "./authority";
import { prepareSandboxCheckout, readSandboxCheckout } from "./native";
import { cleanupOriginalCheckout } from "./cleanup";
import type { SandboxCheckoutRecoveryAuthority } from "./contracts";

export async function dispatchSandboxCheckoutRecovery({ request, authority, database, stripe }: {
  request: Request; authority: SandboxCheckoutRecoveryAuthority; database: D1Database; stripe: () => Promise<Stripe>;
}): Promise<Response | null> {
  if (new URL(request.url).pathname !== CHECKOUT_RECOVERY_SETUP_PATH) {
    return null;
  }
  const headers = { "cache-control": "no-store", "content-type": "application/json" };
  try {
    const kind = await readCheckoutSetupEnvelope({ request, authority });
    const runtime = { authority, database, stripe: await stripe() };
    if (kind === "prepare") {
      return Response.json(await prepareSandboxCheckout(runtime), { headers });
    }
    const saved = await readSandboxCheckout({ ...runtime, forCleanup: kind === "cleanup" });
    const result = kind === "read" ? saved : await cleanupOriginalCheckout({ ...runtime, original: saved.original });
    return Response.json(result, { headers });
  } catch {
    // Never reflect generated authority, capability or provider error payloads.
    return Response.json({ status: "refused", original: null, purchaseId: null, reason: "setup_refused" }, { status: 409, headers });
  }
}
