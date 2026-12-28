/** @aiPurpose Compose current public/private HTTP graphs and native protocol adapters. */
import "server-only";
import { Hono } from "hono";

import { createApiGateway } from "@xsaas/saas-server/runtime/http/gateway.ts";
import type { ApiApp, ApiEnv, ApiGatewayOptions } from "@xsaas/saas-server/runtime/http/types.ts";
import { createApplicationHttpOperationDependencies } from "./http-operation";

export function createHttpApplication({ publicApi, authenticateBearer }: Pick<ApiGatewayOptions, "publicApi" | "authenticateBearer">): ApiApp {
  return createApiGateway({
    publicApi,
    authenticateBearer,
    async loadBrowserApi() {
      const [{ createBrowserContractRoutes }, { createBrowserHttpOperation }, { browserHttpContextProviders }] = await Promise.all([
        import("@xsaas/app/generated/http/browser-routes.ts"),
        import("@xsaas/saas-server/runtime/http/runtime/browser-operation.ts"),
        import("@xsaas/app/generated/composition/generated-browser-context.ts"),
      ]);
      const guard = createBrowserHttpOperation(createApplicationHttpOperationDependencies());
      const browser = new Hono<ApiEnv>();
      browser.route("/", createBrowserContractRoutes({ guard, providers: browserHttpContextProviders }));
      return browser;
    },
    async loadBrowserRpcApi() {
      const [{ createBrowserRpcContractRoutes }, { createBrowserHttpOperation }, { browserRpcContextProviders }] = await Promise.all([
        import("@xsaas/app/generated/http/browser-rpc-routes.ts"),
        import("@xsaas/saas-server/runtime/http/runtime/browser-operation.ts"),
        import("@xsaas/app/generated/composition/generated-browser-rpc-context.ts"),
      ]);
      const guard = createBrowserHttpOperation(createApplicationHttpOperationDependencies());
      const browser = new Hono<ApiEnv>();
      browser.route("/", createBrowserRpcContractRoutes({ guard, providers: browserRpcContextProviders }));
      return browser;
    },
    async handleAuthentication(request) {
      const { createApplicationAuth } = await import("./identity/auth");
      return createApplicationAuth().handler(request);
    },
    async getCmsImage({ request, path }) {
      const [{ GET }, { createApplicationCmsImageReader }] = await Promise.all([
        import("@xsaas/saas-server/runtime/http/resources/cms-images.ts"), import("./cms/media/images"),
      ]);
      return GET({ request, path, createImageReader: createApplicationCmsImageReader });
    },
    async postStripeWebhook(request) {
      const [{ POST }, { handleApplicationStripeEvent }, { createApplicationStripeWebhookAuth }] = await Promise.all([
        import("@xsaas/saas-server/runtime/http/webhooks/stripe.ts"), import("./billing/stripe"), import("./identity/auth"),
      ]);
      return POST({ request, dispatch: handleApplicationStripeEvent, createAuth: createApplicationStripeWebhookAuth });
    },
  });
}
