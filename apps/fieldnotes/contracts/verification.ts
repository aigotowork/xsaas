import { browserOperation } from "@xsaas/saas-server/contracts/browser-operation.ts";
import { verifyEmailSchema } from "@xsaas/saas-server/modules/identity/schemas/authentication/verify-email.schema.ts";
import { successSchema } from "@xsaas/saas-server/modules/api/schemas/common.schema.ts";

export const verificationContract = {
  verifyEmail: browserOperation({
    operationId: "verifyEmail", auth: "none", rateLimit: "EMAIL", browserHttp: true, serverAction: false,
    input: verifyEmailSchema, output: successSchema,
  }),
};
