/** @aiPurpose Validate target structure and registered resource ownership after the caller authority gate. */
import "server-only";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { billingTargetSchema } from "../catalog/schemas";
import type { BillingTarget } from "../catalog/contracts";
import type { BillingAdapters } from "./contracts";

/** @aiPurpose Check actual resource ownership for user and staff services. @aiUsage Call after the caller's workspace or staff gate; this function grants no membership. */
export async function assertBillingResourceTarget({ target, adapters }: {
  target: BillingTarget;
  adapters: BillingAdapters;
}): Promise<BillingTarget> {
  const parsed = billingTargetSchema.safeParse(target);
  if (!parsed.success) {
    throw new ActionError("BAD_REQUEST", { key: "Client.BillingPlatform.errorTargetInvalid" });
  }
  const validated = parsed.data;
  if (validated.resource) {
    const resource = adapters.resources.find((adapter) => adapter.kind === validated.resource?.kind);
    if (!resource || await resource.getWorkspaceId({ resourceId: validated.resource.id }) !== validated.workspaceId) {
      throw new ActionError("NOT_FOUND", { key: "Client.BillingPlatform.errorResourceNotFound" });
    }
  }
  return { workspaceId: validated.workspaceId, ...(validated.resource ? { resource: validated.resource } : {}) };
}

