/** @aiPurpose Keep storage failures private while preserving deliberate email action errors. */
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";

export function emailStorageFailure(error: unknown): never {
  if (error instanceof ActionError && error.messageKey) {
    throw error;
  }
  throw new ActionError("EMAIL_STORAGE_UNAVAILABLE", { key: "Server.mailOutbound.unavailable" });
}
