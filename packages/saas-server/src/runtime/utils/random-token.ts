import { encodeHexLowerCase } from "@oslojs/encoding";

const RANDOM_ID_BYTES = 18;
const UUID_BYTES = 16;

export function createBase64UrlToken(byteLength: number): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);

  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }

  return btoa(binary)
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
}

export function createRandomId(): string {
  return createBase64UrlToken(RANDOM_ID_BYTES);
}

/** Preserve UUID v4 wire contracts in browsers where randomUUID requires HTTPS. */
export function createRandomUuid(): string {
  const bytes = new Uint8Array(UUID_BYTES);
  crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = encodeHexLowerCase(bytes);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function createHexId(byteLength: number): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);

  return encodeHexLowerCase(bytes);
}

export async function hashToken(token: string): Promise<string> {
  const hashBuffer = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(token),
  );

  return encodeHexLowerCase(new Uint8Array(hashBuffer));
}
