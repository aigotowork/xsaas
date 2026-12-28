/** @aiPurpose Localize tag overflow without sending server link callbacks to the browser. */
"use client";
import { clientCommonMessages } from "@xsaas/app/generated/i18n/messages.ts";


import { useMessages } from "@xsaas/i18n/client.ts";

/**
 * @aiPurpose Display the number of additional CMS tags in the current locale.
 * @aiUsage Render inside a tag badge; the parent retains tag rendering and link callbacks.
 */
export function CmsEntryTagsOverflow({ count }: CmsEntryTagsOverflowProps) {
  const t = useMessages(clientCommonMessages);
  return t.moreTags( { count });
}

interface CmsEntryTagsOverflowProps {
  count: number;
}
