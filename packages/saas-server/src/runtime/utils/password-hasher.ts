/** @aiPurpose Hash and verify the one supported Workers-safe password format. */
import "server-only";

import { timingSafeEqual } from "node:crypto";
import { decodeBase64urlIgnorePadding, encodeBase64urlNoPadding } from "@oslojs/encoding";

const PASSWORD_HASH_ALGORITHM = "pbkdf2-sha256";
// Production workerd rejects PBKDF2 above 100k iterations; local workerd does not enforce that cap.
const PASSWORD_HASH_ITERATIONS = 100_000;
const PASSWORD_HASH_BYTES = 32;
const PASSWORD_SALT_BYTES = 16;
const MAX_STORED_PASSWORD_HASH_LENGTH = 256;

/** @aiPurpose Create a salted, versioned password hash within the production Workers CPU limits. @aiUsage Native auth and account bootstrap share this hasher; providedSalt is for deterministic fixtures. */
export async function hashPassword({ password, providedSalt }: HashPasswordParams): Promise<string> {
  const salt = providedSalt ?? crypto.getRandomValues(new Uint8Array(PASSWORD_SALT_BYTES));
  if (salt.byteLength !== PASSWORD_SALT_BYTES) {
    throw new RangeError(`Password salt must be ${PASSWORD_SALT_BYTES} bytes`);
  }
  const hash = await derivePasswordHash({ password, salt });
  return [PASSWORD_HASH_ALGORITHM, PASSWORD_HASH_ITERATIONS, encodeBase64urlNoPadding(salt), encodeBase64urlNoPadding(hash)].join("$");
}

/** @aiPurpose Verify only the supported password format with a timing-safe byte comparison. @aiUsage Native authentication consumes isValid; unsupported or malformed stored values are rejected. */
export async function verifyPassword({ storedHash, passwordAttempt }: VerifyPasswordParams): Promise<{ isValid: boolean }> {
  const parsed = parsePasswordHash(storedHash);
  if (!parsed) {
    return { isValid: false };
  }
  const attemptedHash = await derivePasswordHash({ password: passwordAttempt, salt: parsed.salt });
  return { isValid: timingSafeEqual(attemptedHash, parsed.hash) };
}

async function derivePasswordHash({ password, salt }: { password: string; salt: Uint8Array<ArrayBuffer> }): Promise<Uint8Array<ArrayBuffer>> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), { name: "PBKDF2" }, false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: PASSWORD_HASH_ITERATIONS, hash: "SHA-256" }, key, PASSWORD_HASH_BYTES * 8));
}

function parsePasswordHash(storedHash: string): { salt: Uint8Array<ArrayBuffer>; hash: Uint8Array<ArrayBuffer> } | null {
  if (!storedHash || storedHash.length > MAX_STORED_PASSWORD_HASH_LENGTH) {
    return null;
  }
  const [algorithm, iterations, saltValue, hashValue, extra] = storedHash.split("$");
  if (algorithm !== PASSWORD_HASH_ALGORITHM || iterations !== String(PASSWORD_HASH_ITERATIONS) || extra !== undefined) {
    return null;
  }
  const salt = decodeBase64Url(saltValue ?? "");
  const hash = decodeBase64Url(hashValue ?? "");
  if (salt?.byteLength !== PASSWORD_SALT_BYTES || hash?.byteLength !== PASSWORD_HASH_BYTES) {
    return null;
  }
  return { salt, hash };
}

function decodeBase64Url(value: string): Uint8Array<ArrayBuffer> | null {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) {
    return null;
  }
  try {
    const decoded = new Uint8Array(decodeBase64urlIgnorePadding(value));
    return encodeBase64urlNoPadding(decoded) === value ? decoded : null;
  } catch {
    return null;
  }
}

interface HashPasswordParams {
  password: string;
  providedSalt?: Uint8Array<ArrayBuffer>;
}

interface VerifyPasswordParams {
  storedHash: string;
  passwordAttempt: string;
}
