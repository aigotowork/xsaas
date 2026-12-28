/** @aiPurpose Compile positive and rejected ICU calls against generated message contracts. */
import type { createTranslator, Messages } from "use-intl/core";
import type { ClientDashboardBillingMessages, ClientMcpMessages } from "@xsaas/app/generated/i18n/messages.ts";
import type { MessageCatalog } from "@xsaas/app/generated/i18n/catalog.d.ts";
import { ActionError, type ActionErrorMessage } from "@xsaas/saas-server/contracts/action-error.ts";

declare module "use-intl/core" {
  interface AppConfig {
    Messages: MessageCatalog;
  }
}

declare const billing: ClientDashboardBillingMessages;
declare const mcp: ClientMcpMessages;
declare const t: ReturnType<typeof createTranslator<Messages, "Client.Dashboard.Billing">>;

billing.seatsFeature({ seats: 3 });
billing.format("seatsFeature", { seats: 1 });
void mcp.docsCrossLink.rich({ link: (chunks) => chunks });
mcp.docsCrossLink.markup({ link: (chunks) => `<a>${chunks}</a>` });
t("seatsFeature", { seats: 3 });

// @ts-expect-error ICU plural arguments are required.
billing.seatsFeature();
// @ts-expect-error ICU numeric arguments reject strings.
billing.seatsFeature({ seats: "three" });
// @ts-expect-error ICU parameter names belong to the message.
billing.format("seatsFeature", { count: 3 });
// @ts-expect-error Generated property symbols reject renamed keys.
billing.misspelledHeading();
// @ts-expect-error Rich tags require rendering callbacks.
void mcp.docsCrossLink.rich({ link: "link" });
// @ts-expect-error Rich tags cannot be omitted.
void mcp.docsCrossLink.rich();
// @ts-expect-error Literal type augmentation also protects the original ICU seam.
t("seatsFeature");
// @ts-expect-error The original ICU seam rejects wrong numeric argument types.
t("seatsFeature", { seats: "three" });

new ActionError("CONFLICT", "Already translated");
new ActionError("CONFLICT", { key: "Server.mailOutbound.invalid" });
new ActionError("CONFLICT", { key: "Client.Dashboard.Teams.errorJoinLimit", params: { max: 3 } });
declare const errorKey: "Client.Errors.notAuthenticated" | "Client.Errors.notAuthorized";
new ActionError("CONFLICT", { key: errorKey });
declare const forwardedError: ActionErrorMessage;
new ActionError<string>("CONFLICT", forwardedError);

// @ts-expect-error Unknown message keys are rejected.
new ActionError("CONFLICT", { key: "__unknown_message_for_type_regression__" });
// @ts-expect-error A namespace is not a string leaf.
new ActionError("CONFLICT", { key: "Client.Errors" });
// @ts-expect-error ICU values are required.
new ActionError("CONFLICT", { key: "Client.Dashboard.Teams.errorJoinLimit" });
// @ts-expect-error ICU numeric values reject strings.
new ActionError("CONFLICT", { key: "Client.Dashboard.Teams.errorJoinLimit", params: { max: "3" } });
// @ts-expect-error ICU values cannot widen the inferred message key.
new ActionError("CONFLICT", { key: "Client.Dashboard.Teams.errorJoinLimit", params: { count: 3 } });
// @ts-expect-error Parameterless messages reject extra values.
new ActionError("CONFLICT", { key: "Server.mailOutbound.invalid", params: { max: 3 } });
// @ts-expect-error Trusted broad adapters still require a known key.
new ActionError<string>("CONFLICT", { key: "__unknown_message_for_type_regression__" });
