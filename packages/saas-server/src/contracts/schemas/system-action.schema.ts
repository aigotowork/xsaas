import { collectionSchema } from "@xsaas/app/config/cms-collections.ts";
import { z } from "@xsaas/saas-server/contracts/validation.ts";

// Only the two search actions read a collection. A variant, not one flat object, so
// `{ type: "purge-workers-cdn-cache", collection: "blog" }` is refused instead of silently dropped.
const COLLECTION_ACTION_TYPES = ["rebuild-search-index", "clear-search-cache"] as const;
const GLOBAL_ACTION_TYPES = [
  "clear-cms-cache",
  "purge-vinext-kv-cache",
  "purge-workers-cdn-cache",
  "purge-edge-html-cache",
  "purge-cloudflare-cdn-cache",
] as const;

// Strict arms, because a plain object would strip `collection` instead of refusing it.
export const systemActionSchema = z.discriminatedUnion("type", [
  z.strictObject({
    type: z.enum(COLLECTION_ACTION_TYPES),
    collection: collectionSchema.optional(),
  }),
  z.strictObject({ type: z.enum(GLOBAL_ACTION_TYPES) }),
]);

// oxlint-disable-next-line project/no-unused-module-exports -- Schemas intentionally export validation contracts and inferred types together.
export type SystemAction = z.output<typeof systemActionSchema>;
