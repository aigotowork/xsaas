import handler from "vinext/server/fetch-handler";
import { createFieldnotesHttpApplication } from "../server/http.ts";
import { runWithFrameworkRequest } from "@xsaas/saas-vinext/utils/request-transport.ts";
import { withBaselineSecurityHeaders } from "@xsaas/saas-cloudflare/runtime/security-headers.ts";

const api = createFieldnotesHttpApplication();

/** Only the chosen native HTTP graph precedes the Vinext host; no default application is imported. */
export default {
  async fetch(request, env, context) {
    const url = new URL(request.url);
    const { pathname } = url;
    let response: Response;
    if (pathname === "/_worker/health") {
      response = request.method === "GET" || request.method === "HEAD"
        ? new Response(request.method === "HEAD" ? null : JSON.stringify({ ok: true }), {
          status: 200,
          headers: { "cache-control": "no-store", "content-type": "application/json" },
        })
        : new Response(null, { status: 405, headers: { allow: "GET, HEAD", "cache-control": "no-store" } });
    } else if (pathname === "/_worker/ready") {
      if (request.method !== "GET" && request.method !== "HEAD") {
        response = new Response(null, { status: 405, headers: { allow: "GET, HEAD", "cache-control": "no-store" } });
      } else {
        const { readinessResponse } = await import("@xsaas/saas-cloudflare/runtime/readiness.ts");
        response = await readinessResponse({ env, method: request.method });
      }
    } else {
      response = pathname.startsWith("/api/")
        ? await api.fetch(request, env, context)
        : await runWithFrameworkRequest({ method: request.method, run: () => handler.fetch(request, env, context) });
    }
    return withBaselineSecurityHeaders({ response, url });
  },
} satisfies ExportedHandler<Env>;
