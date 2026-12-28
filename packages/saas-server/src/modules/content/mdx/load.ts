/** @aiPurpose Load a published body or locale text shard using generated, finite import maps. */
import "server-only";
import bodies from "virtual:content-bodies";
import text from "virtual:content-text";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import type { FileContentBodyModule } from "../file-types";

/** @aiPurpose Load one compiled body. @aiUsage Pass a token from the current manifest. */
export async function loadFileContentBody({ token }: { token: string }): Promise<FileContentBodyModule["default"] | null> {
  const load = Object.hasOwn(bodies, token) ? bodies[token] : undefined;
  return load ? (await load()).default : null;
}

/** @aiPurpose Load build-produced machine text. @aiUsage Supply the entry's real locale and token. */
export async function loadFileContentText({ token, locale }: { token: string; locale: Locale }) {
  const shard = await text[locale]?.();
  return shard && Object.hasOwn(shard.default, token) ? shard.default[token] : null;
}
