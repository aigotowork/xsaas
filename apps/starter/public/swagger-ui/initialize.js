/** @aiPurpose Load the single public spec with explicit, same-origin GET/HEAD execution only. */
"use strict";

(() => {
  const OPENAPI_PATH = "/api/v1/openapi.json";
  const API_PATH_PREFIX = "/api/v1/";
  const SUBMIT_METHODS = ["get", "head"];

  function reportStatus(type) {
    if (window.parent !== window) {
      window.parent.postMessage({ type }, window.location.origin);
    }
  }

  // Rebind the document's configured server to this origin, including in local previews.
  function restrictRequest(request) {
    const target = new URL(request.url, window.location.origin);
    const method = (request.method || "GET").toLowerCase();
    if (!SUBMIT_METHODS.includes(method) || !target.pathname.startsWith(API_PATH_PREFIX)) {
      throw new Error("PLAYGROUND_REQUEST_NOT_ALLOWED");
    }
    request.url = `${window.location.origin}${target.pathname}${target.search}`;
    request.credentials = "omit";
    request.withCredentials = false;
    request.redirect = "error";
    return request;
  }

  if (typeof window.SwaggerUIBundle !== "function" || !document.getElementById("swagger-ui-styles")?.sheet) {
    reportStatus("swagger-ui:failed");
    return;
  }

  try {
    const ui = window.SwaggerUIBundle({
      url: OPENAPI_PATH,
      dom_id: "#swagger-ui",
      layout: "BaseLayout",
      presets: [window.SwaggerUIBundle.presets.apis],
      validatorUrl: null,
      queryConfigEnabled: false,
      persistAuthorization: false,
      withCredentials: false,
      supportedSubmitMethods: SUBMIT_METHODS,
      tryItOutEnabled: false,
      deepLinking: true,
      filter: true,
      displayRequestDuration: true,
      docExpansion: "list",
      requestInterceptor: restrictRequest,
      responseInterceptor(response) {
        if (new URL(response.url, window.location.origin).pathname === OPENAPI_PATH && response.status >= 400) {
          reportStatus("swagger-ui:failed");
        }
        return response;
      },
      onComplete() {
        reportStatus(ui.specSelectors.specJson().get("openapi") ? "swagger-ui:ready" : "swagger-ui:failed");
      },
    });
  } catch {
    reportStatus("swagger-ui:failed");
  }
})();
