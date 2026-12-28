import type { RootContent } from "hast";
import { sharedLowlight } from "./lowlight.ts";

/** @aiPurpose Produce a shared syntax-highlighted document fragment for editor and static content. @aiUsage Pass source code and an optional registered language; unsupported or invalid languages retain readable plain text. */
export function highlightCode({ code, language }: { code: string; language?: string }): RootContent[] {
  if (typeof language === "string" && language && sharedLowlight.registered(language)) {
    try {
      return sharedLowlight.highlight(language, code).children;
    } catch {
      // An invalid language input must not hide the source text.
    }
  }
  return [{ type: "text", value: code }];
}
