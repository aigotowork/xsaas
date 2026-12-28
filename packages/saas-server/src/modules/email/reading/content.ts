import "server-only";
import type { EmailDependencies } from "../ports";

import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { EMAIL_BODY_MAX_BYTES } from "../constants";

export function createEmailContentReader(dependencies: EmailDependencies) {
  return { readEmailObject, readEmailText };

  /** Internal private R2 read. Callers must authorize support content before supplying a key. */
  async function readEmailObject(key: string) {
    const object = await dependencies.content.get(key);
    if (!object) {
      throw new ActionError("EMAIL_CONTENT_UNAVAILABLE", { key: "Server.mailOutbound.unavailable" });
    }
    return object;
  }

  async function readEmailText(key: string): Promise<string> {
    const object = await readEmailObject(key);
    if (object.size > EMAIL_BODY_MAX_BYTES) {
      await object.body.cancel();
      throw new ActionError("EMAIL_CONTENT_UNAVAILABLE", { key: "Server.mailOutbound.unavailable" });
    }
    return object.text();
  }
}
