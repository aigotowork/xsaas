import { isLocalHostname } from "@xsaas/saas-server/contracts/policy.ts";

const SITE_URL_MAX_LENGTH = 2048;

/** Resolve origins from explicit application deployment inputs without reading an environment. */
export function resolveSiteUrl({ productionUrl, developmentUrl, override, production }: {
  productionUrl: string;
  developmentUrl: string;
  override: string | undefined;
  production: boolean;
}): string {
  return parseSiteUrl(override) ?? (production ? productionUrl : developmentUrl);
}

export function parseSiteUrl(value: string | undefined): string | undefined {
  const normalized = value?.trim();
  if (!normalized || normalized.length > SITE_URL_MAX_LENGTH) {
    return undefined;
  }
  try {
    const url = new URL(normalized);
    if ((url.protocol !== "https:" && url.protocol !== "http:") || url.username || url.password || url.pathname !== "/" || url.search || url.hash) {
      return undefined;
    }
    return url.origin;
  } catch {
    return undefined;
  }
}

/** Permit standalone development clients only on the configured loopback hostname. */
export function selectTrustedAuthOrigins({ siteUrl, development, ports }: {
  siteUrl: string;
  development: boolean;
  ports: readonly number[];
}): string[] {
  const normalized = parseSiteUrl(siteUrl);
  if (!normalized) {
    throw new Error("auth_invalid_site_origin");
  }
  const site = new URL(normalized);
  const origins = new Set([site.origin]);
  if (!development || !isLocalHostname(site.hostname)) {
    return [...origins];
  }
  for (const port of ports) {
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      throw new RangeError("auth_invalid_development_port");
    }
    const origin = new URL(site.origin);
    origin.port = String(port);
    origins.add(origin.origin);
  }
  return [...origins];
}
