import "server-only";
import { runWithFrameworkRequest } from "./request-transport.ts";

import type { PublicOperationPolicy } from "@xsaas/saas-server/contracts/public-operation.ts";
import type { ActionServerError } from "@xsaas/saas-vinext/actions/safe-action.ts";
import { redirectToSignIn } from "@xsaas/saas-vinext/utils/auth-redirect.ts";
import { withOperationSpan } from "@xsaas/saas-cloudflare/observability/operation.ts";
import { identifyInvocation, markInvocationPhase } from "@xsaas/saas-cloudflare/observability/invocation.ts";

// The one `ActionError` code that actually means "your session is gone". Every other failure a
// server action can report is a different problem wearing the same envelope.
const UNAUTHENTICATED_ERROR_CODE = "NOT_AUTHORIZED";

interface PageActionResult<T> {
  data?: T;
  serverError?: ActionServerError;
}

type PageActionOutcome<T> =
  | { ok: true; data: T }
  | { ok: false; code: string; message: string };

/**
 * Unwraps a server action awaited during a page render.
 *
 * Only a genuinely unauthenticated caller is sent to sign-in — reporting anything else as "signed
 * out" bounces a user with a perfectly good session to `/sign-in`. Every other failure is handed
 * back for the page to render: throwing would reach the error boundary with its message stripped
 * in production, and the message (a rate limit's retry window, say) is the whole point.
 */
export async function resolvePageAction<T>(
  result: PageActionResult<T>,
): Promise<PageActionOutcome<T>> {
  if (result.serverError?.code === UNAUTHENTICATED_ERROR_CODE) {
    return redirectToSignIn();
  }

  if (result.serverError) {
    return { ok: false, code: result.serverError.code, message: result.serverError.message };
  }

  // Not a user-facing state: an action either resolves with data or reports why it could not.
  // Let the boundary have it rather than inventing copy for a case that means we have a bug.
  if (result.data === undefined) {
    throw new Error("Server action resolved without data or an error.");
  }

  return { ok: true, data: result.data };
}

/** @aiPurpose Read an internal server projection with the operation's declared admission and shared error handling.
 * @aiUsage Use when an RSC needs richer service data than the intentionally narrow public DTO. */
export async function resolvePageRead<T>({ operation, read }: {
  operation: PageReadOperation;
  read: () => Promise<T>;
}): Promise<PageActionOutcome<T>> {
  return runWithFrameworkRequest({ method: "GET", run: async () => {
    const { meta: policy, route } = operation["~orpc"];
    if (!route.operationId) {
      throw new Error("A page read requires an operationId.");
    }
    identifyInvocation({ operationId: route.operationId });
    let result: PageActionResult<T>;
    try {
      const data = await withOperationSpan({
        operationId: route.operationId,
        surface: "public",
        transport: "rsc",
        run: async () => {
          markInvocationPhase("context");
          const { createBrowserOperationContext } = await import("@xsaas/saas-vinext/actions/application-operation-context.ts");
          const context = await createBrowserOperationContext(policy);
          await context.authorize();
          markInvocationPhase("procedure");
          return read();
        },
      });
      result = { data };
    } catch (error) {
      const { resolveServerError } = await import("@xsaas/saas-vinext/actions/safe-action.ts");
      result = { serverError: await resolveServerError(error) };
    }

    return resolvePageAction(result);
  } });
}

interface PageReadOperation {
  "~orpc": {
    meta: PublicOperationPolicy;
    route: { operationId?: string };
  };
}
