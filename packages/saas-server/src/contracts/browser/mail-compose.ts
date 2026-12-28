import { browserOperation } from "@xsaas/saas-server/contracts/browser-operation.ts";
import { emailAdmissionSchema } from "@xsaas/saas-server/modules/api/schemas/email.schema.ts";
import { composeEmailSchema } from "@xsaas/saas-server/modules/communications/schemas/email.schema.ts";

export const mailComposeContract = {
  sendEmail: browserOperation({ operationId: "sendEmail", serverAction: "mail-compose", auth: "admin", input: composeEmailSchema, output: emailAdmissionSchema }),
};
