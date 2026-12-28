import { maxString, z } from "@xsaas/saas-server/contracts/validation.ts";

// The longest export name today is under 50 characters; the bound is the rule every string follows.
const ACTION_NAME_MAX_LENGTH = 100;

// Code sets this with `.metadata(...)` on each action, never a caller. `safe-action.ts` puts the
// name on the action's trace span, and `safe-action-names.test.ts` pins it to the export name.
export const actionMetadataSchema = z.object({
  actionName: maxString(ACTION_NAME_MAX_LENGTH),
  operationId: maxString(ACTION_NAME_MAX_LENGTH).optional(),
  surface: z.enum(["public", "admin", "app"]).optional(),
});
