"use client";

import { clientExampleMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import type { LibraryItem } from "../../contracts/workspace-library.ts";

export function LibraryArticleReference({ content }: { content: LibraryItem["content"] }) {
  const t = useMessages(clientExampleMessages);
  if (content.state === "available") {
    return <a className="font-medium underline" href={content.pathname}>{content.title}</a>;
  }
  return <p>{content.state === "unavailable" ? t.referenceUnavailable() : t.referenceUnresolved()}</p>;
}

export function LibraryEntrySnapshot({ entry }: { entry: Pick<LibraryItem, "content" | "note" | "revision"> }) {
  return <div className="space-y-2">
    <LibraryArticleReference content={entry.content} />
    <p className="whitespace-pre-wrap break-words">{entry.note}</p>
    <LibraryEntryRevision revision={entry.revision} />
  </div>;
}

export function LibraryEntryRevision({ revision }: { revision: LibraryItem["revision"] }) {
  const t = useMessages(clientExampleMessages);
  return <p className="text-sm text-muted-foreground">{t.revision({ revision })}</p>;
}
