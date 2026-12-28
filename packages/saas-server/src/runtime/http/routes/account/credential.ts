import "server-only";
import { implement } from "@orpc/server";
import { operationMiddleware, type OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";
import { credentialContract } from "@xsaas/saas-server/contracts/public/credential.ts";
import { requirePrincipal, type ApiPrincipal } from "@xsaas/saas-server/runtime/operation/principal.ts";
import type { z } from "@xsaas/saas-server/contracts/validation.ts";
import { credentialSchema } from "@xsaas/saas-server/modules/api/schemas/credential.schema.ts";
// Read off the audience the principal always carries, so the id survives even after the owner has
// lost the membership — the state that makes a team key inert. Id only: name and slug stay behind
// the `teams:read` scope that this route deliberately does not require.
function toTeamDto(principal: ApiPrincipal): z.output<typeof credentialSchema>["team"] {
  const { audience } = principal;
  return audience.type === "team" ? { id: audience.teamId } : null;
}
// Typed against the documented schema: a field renamed on one side without the other is a
// compile error, not a wrong public document that still passes CI.
function toCredentialDto(principal: ApiPrincipal): z.output<typeof credentialSchema> {
  return {
    kind: principal.kind,
    audience: principal.audience.type,
    team: toTeamDto(principal),
    scopes: principal.scopes,
  };
}
const credentialImplementation = implement(credentialContract).$context<{ operation: OperationContext }>().use(operationMiddleware);
export const credentialRouter = credentialImplementation.router({
  getCredential: credentialImplementation.getCredential.handler(() => toCredentialDto(requirePrincipal()))
});
