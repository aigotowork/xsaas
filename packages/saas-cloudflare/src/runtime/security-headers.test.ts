/** @aiPurpose Pin baseline security headers, route-policy precedence and immutable-response handling. */
import { expect, test } from "vitest";
import { withBaselineSecurityHeaders } from "./security-headers";

test("adds baseline headers and HSTS for HTTPS responses", () => {
  const response = withBaselineSecurityHeaders({
    response: Response.json({ ok: true }),
    url: new URL("https://example.test/api/v1/health"),
  });

  expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
  expect(response.headers.get("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
  expect(response.headers.get("X-Frame-Options")).toBe("DENY");
  expect(response.headers.get("Permissions-Policy")).toBe("camera=(), microphone=(), geolocation=()");
  expect(response.headers.get("Content-Security-Policy")).toBe("frame-ancestors 'none'");
  expect(response.headers.get("Strict-Transport-Security")).toBe("max-age=31536000; includeSubDomains");
});

test("omits HSTS for plain HTTP requests", () => {
  const response = withBaselineSecurityHeaders({
    response: new Response("ok"),
    url: new URL("http://localhost:4310/"),
  });

  expect(response.headers.get("Strict-Transport-Security")).toBeNull();
  expect(response.headers.get("X-Frame-Options")).toBe("DENY");
});

test("preserves headers set by the route", () => {
  const response = withBaselineSecurityHeaders({
    response: new Response("ok", {
      headers: {
        "Content-Security-Policy": "default-src 'self'",
        "X-Frame-Options": "SAMEORIGIN",
        "Referrer-Policy": "no-referrer",
      },
    }),
    url: new URL("https://example.test/"),
  });

  expect(response.headers.get("Content-Security-Policy")).toBe("default-src 'self'");
  expect(response.headers.get("X-Frame-Options")).toBe("SAMEORIGIN");
  expect(response.headers.get("Referrer-Policy")).toBe("no-referrer");
  expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
});

test("clones immutable redirect responses before adding headers", () => {
  const redirect = Response.redirect("https://example.test/sign-in", 307);
  const response = withBaselineSecurityHeaders({
    response: redirect,
    url: new URL("https://example.test/dashboard"),
  });

  expect(response.status).toBe(307);
  expect(response.headers.get("Location")).toBe("https://example.test/sign-in");
  expect(response.headers.get("X-Frame-Options")).toBe("DENY");
});

test("allows same-origin framing for /swagger-ui/ assets", () => {
  const response = withBaselineSecurityHeaders({
    response: new Response("<html></html>", { headers: { "Content-Type": "text/html" } }),
    url: new URL("https://example.test/swagger-ui/index.html"),
  });

  expect(response.headers.get("X-Frame-Options")).toBe("SAMEORIGIN");
  expect(response.headers.get("Content-Security-Policy")).toBe("frame-ancestors 'self'");
});
