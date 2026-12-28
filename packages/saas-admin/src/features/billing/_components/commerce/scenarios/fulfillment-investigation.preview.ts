/** @aiPurpose Isolate native financial and resource HTTP reads for the real investigation loader. */
import { fn } from "storybook/test";
import type { browserActionClient as NativeBrowserClient } from "@xsaas/app/generated/browser/client.ts";

/** @aiPurpose Preserve the exact generated browser input/output and cancellation contract. @aiUsage The Storybook host substitutes this module only for investigation and contextual resource importers. */
export const browserActionClient = {
  readConsoleFulfillment: fn<typeof NativeBrowserClient.readConsoleFulfillment>(),
  readConsoleAttempts: fn<typeof NativeBrowserClient.readConsoleAttempts>(),
  getAdminResources: fn<typeof NativeBrowserClient.getAdminResources>(),
};

/** @aiPurpose Reject any unconfigured external read between investigation scenes. @aiUsage Configure only the scenario's native projections after resetting. */
export function resetFulfillmentInvestigationPreview() {
  for (const read of Object.values(browserActionClient)) {
    read.mockReset().mockRejectedValue(new Error("Unconfigured fulfillment browser read"));
  }
}
