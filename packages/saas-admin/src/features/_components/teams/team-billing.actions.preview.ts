/** @aiPurpose Prevent staff subscription cancellation in component previews while preserving the generated Action contract. */
import { fn } from "storybook/test";
import type * as NativeActions from "@xsaas/app/generated/browser/admin-teams.ts";

/** @aiPurpose Control cancellation results at the Action boundary. @aiUsage Storybook alias only; configure each synthetic scenario explicitly. */
export const adminCancelTeamSubscriptionAction = fn<typeof NativeActions.adminCancelTeamSubscriptionAction>().mockImplementation(async () => {
  throw new Error("Unconfigured preview cancellation");
});
