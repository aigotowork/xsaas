import { browserOperation } from "@xsaas/saas-server/contracts/browser-operation.ts";
import { successSchema } from "@xsaas/saas-server/modules/api/schemas/common.schema.ts";
import { submitFeedbackSchema } from "@xsaas/saas-server/modules/communications/schemas/feedback.schema.ts";

export const feedbackBrowserContract = {
  // The web form carries its retry key and resolved locale; public JSON uses a header and optional locale.
  submitFeedback: browserOperation({ operationId: "submitFeedback", serverAction: "feedback", browserAction: false, auth: "none", input: submitFeedbackSchema, output: successSchema }),
};
