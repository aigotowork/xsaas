/** @aiPurpose Compose bounded catalog checkout and browser history query fields. */
import { z } from "@xsaas/saas-server/contracts/validation.ts";
import { billingCheckoutBodySchema } from "../../api/schemas/billing-platform.schema.ts";
import { idField } from "../../../contracts/schemas/fields";

const browserCursor = (z.string().min(1).max(4096)).optional();

export const catalogCheckoutSchema = z.object({ workspaceId: idField(), ...billingCheckoutBodySchema.shape });
export const billingHistoryBrowserQuerySchema = z.object({
  workspaceId: idField(), purchaseCursor: browserCursor, fulfillmentCursor: browserCursor, eventCursor: browserCursor,
});
