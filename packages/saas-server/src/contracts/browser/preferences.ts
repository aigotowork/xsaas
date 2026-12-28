import { browserOperation } from "@xsaas/saas-server/contracts/browser-operation.ts";
import { successSchema } from "@xsaas/saas-server/modules/api/schemas/common.schema.ts";
import { setUserLocaleSchema } from "@xsaas/saas-server/modules/identity/schemas/locale.schema.ts";

export const preferencesContract = {
  setUserLocale: browserOperation({ operationId: "setUserLocale", serverAction: "preferences", auth: "none", rateLimit: "SETTINGS", rateLimitKey: "user-or-ip", input: setUserLocaleSchema, output: successSchema }),
};
