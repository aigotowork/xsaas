/** @aiPurpose Share the trusted Worker metadata header codec without a framework request dependency. */
// The Worker overwrites these headers from request.cf before forwarding to the framework.
export const __INTERNAL_CF_CONTEXT_FIELDS = [
  { key: "city", header: "__INTERNAL_CF_IPCITY" },
  { key: "continent", header: "__INTERNAL_CF_IPCONTINENT" },
  { key: "country", header: "__INTERNAL_CF_IPCOUNTRY" },
  { key: "asOrganization", header: "__INTERNAL_CF_AS_ORGANIZATION" },
  { key: "asn", header: "__INTERNAL_CF_ASN" },
  { key: "colo", header: "__INTERNAL_CF_COLO" },
  { key: 'region', header: '__INTERNAL_CF_REGION' },
  { key: 'postalCode', header: '__INTERNAL_CF_POSTAL_CODE' },
  { key: 'latitude', header: '__INTERNAL_CF_LATITUDE' },
  { key: 'longitude', header: '__INTERNAL_CF_LONGITUDE' },
  { key: 'timezone', header: '__INTERNAL_CF_TIMEZONE' },
  { key: 'isEUCountry', header: '__INTERNAL_CF_IS_EU_COUNTRY', valueKind: 'boolean' },
] as const satisfies ReadonlyArray<{
  key: keyof IncomingRequestCfProperties;
  header: string;
  /** How to interpret the forwarded header. Omit for string (default). */
  valueKind?: 'string' | 'boolean';
}>;

// oxlint-disable-next-line project/no-unused-module-exports -- Utility modules intentionally expose shared app/tooling contracts.
export type CfContextKey = (typeof __INTERNAL_CF_CONTEXT_FIELDS)[number]["key"];

// Geo values carry non-ASCII characters ("São Francisco de Assis"). workerd forwards them as UTF-8
// bytes but warns on every request, so percent-encode on write and decode on read.
export function encodeCfHeaderValue(value: string): string {
  return encodeURIComponent(value);
}

export function decodeCfHeaderValue(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

/** @aiPurpose Decode whitelisted Cloudflare metadata. @aiUsage Supply Worker-normalized headers, never raw inbound client headers. */
export function readCloudflareRequestContext(headers: Headers): CloudflareRequestContext | undefined {
  const context: CloudflareRequestContext = {};
  const fields = context as Record<string, string | boolean | undefined>;
  let hasFields = false;

  for (const field of __INTERNAL_CF_CONTEXT_FIELDS) {
    const raw = headers.get(field.header);
    if (!raw) {
      continue;
    }
    const decoded = decodeCfHeaderValue(raw);
    if ("valueKind" in field && field.valueKind === "boolean") {
      const value = parseBoolean(decoded);
      if (value !== undefined) {
        fields[field.key] = value;
        hasFields = true;
      }
    } else {
      fields[field.key] = decoded;
      hasFields = true;
    }
  }

  return hasFields ? context : undefined;
}

function parseBoolean(raw: string): boolean | undefined {
  const value = raw.trim().toLowerCase();
  if (value === "true" || value === "1" || value === "yes") {
    return true;
  }
  if (value === "false" || value === "0" || value === "no") {
    return false;
  }
  return undefined;
}

export type CloudflareRequestContext = {
  [Field in (typeof __INTERNAL_CF_CONTEXT_FIELDS)[number] as Field["key"]]?: Field extends { valueKind: "boolean" }
    ? boolean
    : string;
};
