import "server-only";

import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";

import type { ApiKeyFeaturePolicy } from "./contracts";
/** @aiPurpose Bind feature admission to its authoritative reader. @aiUsage Reads remain uncached and storage failure never restores defaults. */
export function createApiKeyFeaturePolicy({ readEnabled }: { readEnabled: () => Promise<boolean> }): ApiKeyFeaturePolicy {
  return { areApiKeysEnabled, requireApiKeysEnabled };
  /** Storage failure never restores a deployment default; cookie recovery paths skip this guard. */
  async function areApiKeysEnabled(): Promise<boolean> {
    try {
      return await readEnabled();
    } catch (cause) {
      const unavailable = new ActionError("SERVICE_UNAVAILABLE", { key: "Client.Settings.ApiKeys.errorFeatureUnavailable" });
      unavailable.cause = cause;
      throw unavailable;
    }
  }

  async function requireApiKeysEnabled(): Promise<void> {
    if (!await areApiKeysEnabled()) {
      throw new ActionError("PRECONDITION_FAILED", { key: "Client.Settings.ApiKeys.errorFeatureDisabled" });
    }
  }
}
