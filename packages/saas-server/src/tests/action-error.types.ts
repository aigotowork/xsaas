import { ActionError, type ActionErrorMessage } from "../contracts/action-error";

new ActionError("CONFLICT", { key: "Client.Errors.notAuthenticated" });
new ActionError("CONFLICT", { key: "Client.Dashboard.Teams.errorJoinLimit", params: { max: 3 } });
new ActionError("CONFLICT", { key: "Client.Errors.rateLimitExceeded", params: { minutes: 2 } });
new ActionError("CONFLICT", "Already translated");

// @ts-expect-error Numeric ICU interpolation requires params.
new ActionError("CONFLICT", { key: "Client.Dashboard.Teams.errorJoinLimit" });
// @ts-expect-error Numeric ICU interpolation rejects a string.
new ActionError("CONFLICT", { key: "Client.Dashboard.Teams.errorJoinLimit", params: { max: "three" } });
// @ts-expect-error The parameter name belongs to the selected key.
new ActionError("CONFLICT", { key: "Client.Dashboard.Teams.errorJoinLimit", params: { minutes: 3 } });
// @ts-expect-error Required values cannot be omitted with an empty object.
new ActionError("CONFLICT", { key: "Client.Errors.rateLimitExceeded", params: {} });
// @ts-expect-error A message without interpolation accepts no parameters.
new ActionError("CONFLICT", { key: "Client.Errors.notAuthenticated", params: { arbitrary: 1 } });
// @ts-expect-error A string-array catalog value is not a translatable message.
new ActionError("CONFLICT", { key: "Client.Dashboard.Billing.planContent.pro.features" });
// @ts-expect-error Constructor keys must exist in the generated catalog.
new ActionError("CONFLICT", { key: "Client.Errors.misspelled" });

declare const forwarded: ActionErrorMessage;
new ActionError<string>("CONFLICT", forwarded);
