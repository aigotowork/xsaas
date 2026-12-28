import "server-only";

import { getCloudflareContext } from "@xsaas/saas-cloudflare/runtime/cloudflare-context.ts";
import { hashToken } from "@xsaas/saas-server/runtime/utils/random-token.ts";

// Hash-keyed records validate an ISO expiry and remove invalid or expired payloads.

export interface HashedRecordPayload {
  expiresAt: string;
}

type HashedRecordResult<P extends HashedRecordPayload> =
  | { status: "valid"; payload: P }
  | { status: "expired" | "invalid" | "missing" };

interface PutHashedRecordParams<P extends HashedRecordPayload> {
  secret: string;
  deriveKey: (hash: string) => string;
  payload: Omit<P, "expiresAt">;
  expirationTtlSeconds: number;
}

interface ReadHashedRecordParams<P extends HashedRecordPayload> {
  secret: string;
  deriveKey: (hash: string) => string;
  validate?: (payload: P) => boolean;
}

interface HashedRecordKey {
  secret: string;
  deriveKey: (hash: string) => string;
}

async function getAuthKV() {
  const { env } = await getCloudflareContext();

  if (!env?.KV_STORE) {
    throw new Error("Can't connect to KV store");
  }

  return env.KV_STORE;
}

async function deriveStorageKey({
  secret,
  deriveKey,
}: HashedRecordKey): Promise<string> {
  return deriveKey(await hashToken(secret));
}

function evaluateHashedRecord<P extends HashedRecordPayload>({
  raw,
  validate,
}: {
  raw: string;
  validate?: (payload: P) => boolean;
}): HashedRecordResult<P> {
  try {
    const payload = JSON.parse(raw) as P;

    // Domain checks run first to preserve caller-visible "invalid" over
    // "expired" when both a payload field and the timestamp are bad.
    if (validate && !validate(payload)) {
      return { status: "invalid" };
    }

    const expiresAt = new Date(payload.expiresAt);

    if (Number.isNaN(expiresAt.getTime())) {
      return { status: "invalid" };
    }

    if (new Date() > expiresAt) {
      return { status: "expired" };
    }

    return { status: "valid", payload };
  } catch {
    return { status: "invalid" };
  }
}

export async function putHashedRecord<P extends HashedRecordPayload>({
  secret,
  deriveKey,
  payload,
  expirationTtlSeconds,
}: PutHashedRecordParams<P>): Promise<void> {
  const kv = await getAuthKV();
  const stored = {
    ...payload,
    expiresAt: new Date(Date.now() + expirationTtlSeconds * 1000).toISOString(),
  };

  await kv.put(
    await deriveStorageKey({ secret, deriveKey }),
    JSON.stringify(stored),
    { expirationTtl: expirationTtlSeconds },
  );
}

async function loadHashedRecord({
  secret,
  deriveKey,
}: HashedRecordKey) {
  const kv = await getAuthKV();
  const storageKey = await deriveStorageKey({ secret, deriveKey });
  const raw = await kv.get(storageKey);

  return { kv, storageKey, raw };
}

export async function readHashedRecord<P extends HashedRecordPayload>({
  secret,
  deriveKey,
  validate,
}: ReadHashedRecordParams<P>): Promise<HashedRecordResult<P>> {
  const { kv, storageKey, raw } = await loadHashedRecord({ secret, deriveKey });

  if (!raw) {
    return { status: "missing" };
  }

  const result = evaluateHashedRecord<P>({ raw, validate });

  if (result.status !== "valid") {
    await kv.delete(storageKey);
  }

  return result;
}
