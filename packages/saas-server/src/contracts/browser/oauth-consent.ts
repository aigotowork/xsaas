import { type } from "@orpc/contract";
import { browserOperation } from "@xsaas/saas-server/contracts/browser-operation.ts";
import { oauthConsentSchema, oauthVerifyClientSchema } from "@xsaas/saas-server/modules/identity/schemas/oauth.schema.ts";

export const oauthConsentContract = {
  decideConsent: browserOperation({ operationId: "decideConsent", serverAction: "oauth-consent", auth: "verified", rateLimit: "SETTINGS", rateLimitKey: "user", input: oauthConsentSchema, output: type<{ redirectTo: string }>() }),
  verifyConsentClient: browserOperation({ operationId: "verifyConsentClient", serverAction: "oauth-consent", auth: "admin", rateLimit: "SETTINGS", rateLimitKey: "user", input: oauthVerifyClientSchema, output: type<{ clientId: string }>() }),
};
