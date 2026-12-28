/** @aiPurpose Apply baseline browser security headers without overriding route-specific policy. */

const BASELINE_SECURITY_HEADERS = [
  ["X-Content-Type-Options", "nosniff"],
  ["Referrer-Policy", "strict-origin-when-cross-origin"],
  ["Permissions-Policy", "camera=(), microphone=(), geolocation=()"],
] as const;

const FRAME_OPTIONS_DENY = "DENY";
const FRAME_OPTIONS_SAMEORIGIN = "SAMEORIGIN";
const FRAME_ANCESTORS_NONE = "frame-ancestors 'none'";
const FRAME_ANCESTORS_SELF = "frame-ancestors 'self'";
const SWAGGER_UI_PREFIX = "/swagger-ui/";
const HSTS_VALUE = "max-age=31536000; includeSubDomains";

/**
 * @aiPurpose Add missing baseline headers to a Worker response.
 * @aiUsage Call at the outer response boundary; existing route headers and CSP win.
 */
export function withBaselineSecurityHeaders({ response, url }: { response: Response; url: URL }): Response {
  const allowSameOriginFraming = url.pathname.startsWith(SWAGGER_UI_PREFIX);
  const frameOptions = allowSameOriginFraming ? FRAME_OPTIONS_SAMEORIGIN : FRAME_OPTIONS_DENY;
  const frameAncestors = allowSameOriginFraming ? FRAME_ANCESTORS_SELF : FRAME_ANCESTORS_NONE;

  const apply = (headers: Headers) => {
    for (const [name, value] of BASELINE_SECURITY_HEADERS) {
      if (!headers.has(name)) {
        headers.set(name, value);
      }
    }
    if (!headers.has("X-Frame-Options")) {
      headers.set("X-Frame-Options", frameOptions);
    }
    if (!headers.has("Content-Security-Policy")) {
      headers.set("Content-Security-Policy", frameAncestors);
    }
    if (url.protocol === "https:" && !headers.has("Strict-Transport-Security")) {
      headers.set("Strict-Transport-Security", HSTS_VALUE);
    }
  };

  try {
    apply(response.headers);
    return response;
  } catch {
    // Redirect and subrequest responses expose immutable headers; clone before setting them.
    const headers = new Headers(response.headers);
    apply(headers);
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  }
}
