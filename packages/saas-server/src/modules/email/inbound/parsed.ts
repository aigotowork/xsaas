import "server-only";

import PostalMime, { addressParser, type Email } from "postal-mime";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { emailString, normalizeEmail } from "@xsaas/saas-server/contracts/validation.ts";
import { EMAIL_BODY_MAX_BYTES, EMAIL_MAX_ATTACHMENTS, EMAIL_MAX_MIME_DEPTH, EMAIL_RAW_MAX_BYTES, EMAIL_SUBJECT_MAX_LENGTH } from "../constants";

const INDEX_HEADER_MAX_LENGTH = 998;
const INDEX_CONTENT_TYPE_MAX_LENGTH = 255;
const INDEX_ADDRESS_MAX_COUNT = 50;
const INDEX_REFERENCE_MAX_COUNT = 100;
const PARSER_HEADER_MAX_BYTES = 256 * 1024;
const PARSER_PART_MAX_COUNT = 256;

/** Uses explicit parser budgets before publishing a complete body/attachment generation. */
export async function parseInboundBytes(bytes: ArrayBuffer) {
  if (bytes.byteLength > EMAIL_RAW_MAX_BYTES) {
    throw new ActionError("EMAIL_PARSE_LIMIT", { key: "Server.mailOutbound.invalid" });
  }
  const email = await PostalMime.parse(bytes, {
    attachmentEncoding: "arraybuffer",
    maxNestingDepth: EMAIL_MAX_MIME_DEPTH,
    maxHeadersSize: PARSER_HEADER_MAX_BYTES,
    maxPartCount: PARSER_PART_MAX_COUNT,
    maxRfc822NestingDepth: 0,
    maxForwardedAddresses: INDEX_ADDRESS_MAX_COUNT,
    forceRfc822Attachments: true,
  });
  const text = email.text ?? "";
  if (new TextEncoder().encode(text).byteLength > EMAIL_BODY_MAX_BYTES || email.attachments.length > EMAIL_MAX_ATTACHMENTS) {
    throw new ActionError("EMAIL_PARSE_LIMIT", { key: "Server.mailOutbound.invalid" });
  }
  const headerFrom = singleHeaderAddress({ email, key: "from" });
  const replyToPresent = email.headers.some((header) => header.key === "reply-to");
  const replyTo = singleHeaderAddress({ email, key: "reply-to" });
  return {
    text,
    headerFrom,
    // Ambiguous explicit Reply-To suppresses automatic reply instead of silently choosing From.
    replyAddress: replyToPresent ? replyTo : headerFrom,
    ambiguousReply: replyToPresent && !replyTo,
    ambiguousFrom: email.headers.some((header) => header.key === "from") && !headerFrom,
    subject: email.subject?.slice(0, EMAIL_SUBJECT_MAX_LENGTH) || null,
    rfcMessageId: validMessageId(email.messageId),
    inReplyTo: validMessageId(email.inReplyTo),
    references: (email.references?.match(/<[^<>\s]+>/g) ?? []).map(validMessageId).filter((id): id is string => id !== null).slice(-INDEX_REFERENCE_MAX_COUNT),
    attachments: email.attachments.map((part, partOrdinal) => {
      if (typeof part.content === "string") {
        throw new ActionError("EMAIL_CONTENT_UNAVAILABLE", { key: "Server.mailOutbound.unavailable" });
      }
      const content = part.content instanceof Uint8Array ? part.content : new Uint8Array(part.content);
      return {
        partOrdinal,
        filename: part.filename?.slice(0, EMAIL_SUBJECT_MAX_LENGTH) || null,
        contentType: part.mimeType.slice(0, INDEX_CONTENT_TYPE_MAX_LENGTH),
        bytes: content.byteLength,
        disposition: part.disposition === "inline" ? "inline" as const : "attachment" as const,
        contentId: part.contentId?.slice(0, INDEX_HEADER_MAX_LENGTH) ?? null,
        content,
      };
    }),
  };
}

function singleHeaderAddress({ email, key }: { email: Email; key: string }): string | null {
  const headers = email.headers.filter((header) => header.key === key);
  if (headers.length !== 1) {
    return null;
  }
  const values = addressParser(headers[0].value);
  if (values.length !== 1) {
    return null;
  }
  const address = values[0].address;
  return address && emailString().safeParse(address).success ? address : null;
}

export function compatibleEmailContact({ contact, address }: { contact: string | null; address: string | null }): boolean {
  return !!contact && !!address && normalizeEmail(contact) === normalizeEmail(address);
}

function validMessageId(value: string | undefined): string | null {
  return value && value.length <= INDEX_HEADER_MAX_LENGTH && /^<[^<>\s]+>$/.test(value) ? value : null;
}
