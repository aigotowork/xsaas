/** @aiPurpose Expose trusted payment facts through the Billing payment facts Repo. */
import "server-only";
import type { CommerceRuntime } from "../runtime";
import type { TrustedPaymentReader, TrustedPaymentSnapshot } from "./contracts";

/** @aiPurpose Persist signature-verified immutable evidence through the supplied Billing Repo. */
export function persistPaymentSnapshot({ snapshot, runtime }: { snapshot: TrustedPaymentSnapshot; runtime: CommerceRuntime }): Promise<void> {
  return runtime.repo.paymentFacts.persistSnapshot({ snapshot, now: runtime.now });
}

/** @aiPurpose Provide bounded original-payment reads after the caller's authority checks. */
export function createTrustedPaymentReader({ runtime }: { runtime: CommerceRuntime }): TrustedPaymentReader {
  return runtime.repo.paymentFacts;
}
