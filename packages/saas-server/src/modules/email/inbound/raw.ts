import "server-only";

import { createHash } from "node:crypto";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { EMAIL_RAW_MAX_BYTES } from "../constants";

/** Counts actual bytes before R2 persistence; rawSize is only an early rejection hint. */
export async function readInboundBytes(raw: ReadableStream<Uint8Array>) {
  const reader = raw.getReader();
  const chunks: Uint8Array[] = [];
  const digest = createHash("sha256");
  let bytes = 0;
  try {
    while (true) {
      const part = await reader.read();
      if (part.done) {
        break;
      }
      bytes += part.value.byteLength;
      if (bytes > EMAIL_RAW_MAX_BYTES) {
        await reader.cancel().catch(() => undefined);
        throw new ActionError("EMAIL_CONTENT_TOO_LARGE", { key: "Server.mailOutbound.invalid" });
      }
      digest.update(part.value);
      chunks.push(part.value);
    }
  } finally {
    reader.releaseLock();
  }
  const content = new Uint8Array(bytes);
  let offset = 0;
  for (const chunk of chunks) {
    content.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { content, fingerprint: digest.digest("hex") };
}
