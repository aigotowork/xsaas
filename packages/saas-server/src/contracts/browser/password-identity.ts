/** @aiPurpose Select password login and logout without registration, invitations or social identity. */
import { type } from "@orpc/contract";
import { browserOperation } from "@xsaas/saas-server/contracts/browser-operation.ts";
import { z } from "@xsaas/saas-server/contracts/validation.ts";
import { successSchema } from "@xsaas/saas-server/modules/api/schemas/common.schema.ts";
import { signInSchema } from "@xsaas/saas-server/modules/identity/schemas/authentication/signin.schema.ts";
import type { SignInSuccess } from "@xsaas/saas-server/modules/identity/auth/password-sign-in.ts";

export const passwordIdentityContract = {
  signIn: browserOperation({ operationId: "signIn", serverAction: "identity", auth: "none", input: signInSchema, output: type<SignInSuccess>() }),
  signOut: browserOperation({ operationId: "signOut", serverAction: "identity", auth: "none", rateLimit: "SIGN_OUT", input: z.void(), output: successSchema }),
};
