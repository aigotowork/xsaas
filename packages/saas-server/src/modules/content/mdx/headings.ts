/** @aiPurpose Share deterministic heading identities between build-time MDX and CMS rendering. */
import { generateSlug } from "../../../runtime/utils/slugify.ts";

/** @aiPurpose Allocate a heading anchor. @aiUsage Reuse one map for a whole document. */
export function nextHeadingId({ usedIds, text }: { usedIds: Map<string, number>; text: string }): string {
  const baseId = generateSlug(text) || "section";
  const currentCount = usedIds.get(baseId) ?? 0;
  usedIds.set(baseId, currentCount + 1);
  return currentCount > 0 ? `${baseId}-${currentCount + 1}` : baseId;
}
