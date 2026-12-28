import { describe, expect, test } from "vitest";

import { selectTrustedAuthOrigins } from "../auth-origins.ts";

const PORTS = [5310, 5311, 5312] as const;

describe("configured authentication origins", () => {
  test.each(["localhost", "127.0.0.1", "[::1]", "preview.localhost"])("allows only the selected %s hostname's explicit development ports", (hostname) => {
    const origins = selectTrustedAuthOrigins({ siteUrl: `http://${hostname}:${PORTS[0]}`, development: true, ports: PORTS });

    expect(origins).toEqual(PORTS.map((port) => `http://${hostname}:${port}`));
    expect(origins.every((origin) => new URL(origin).hostname === hostname)).toBe(true);
  });

  test("production trusts only the configured site, including on loopback", () => {
    expect(selectTrustedAuthOrigins({ siteUrl: `http://localhost:${PORTS[0]}`, development: false, ports: PORTS })).toEqual([`http://localhost:${PORTS[0]}`]);
  });

  test.each(["product.example.com", "localhost.example.com", "notlocalhost", "preview.localhost.example.com"])("public hostname %s never receives development-port trust", (hostname) => {
    expect(selectTrustedAuthOrigins({ siteUrl: `https://${hostname}`, development: true, ports: PORTS })).toEqual([`https://${hostname}`]);
  });

  test("retains and deduplicates the configured origin independently of the development port list", () => {
    expect(selectTrustedAuthOrigins({ siteUrl: "https://localhost:5443", development: true, ports: [PORTS[0], PORTS[0]] })).toEqual(["https://localhost:5443", `https://localhost:${PORTS[0]}`]);
  });

  test.each([0, -1, 65536, 1.5, Number.NaN])("rejects an invalid declared development port %s", (port) => {
    expect(() => selectTrustedAuthOrigins({ siteUrl: "http://localhost", development: true, ports: [port] })).toThrow("auth_invalid_development_port");
  });

  test("an invalid configured site cannot turn into a trusted null origin", () => {
    expect(() => selectTrustedAuthOrigins({ siteUrl: "data:text/plain,invalid", development: true, ports: PORTS })).toThrow("auth_invalid_site_origin");
  });
});
