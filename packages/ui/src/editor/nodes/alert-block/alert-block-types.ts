import type { AlertVariant } from "@xsaas/ui/components/feedback/alert.tsx"

export { ALERT_BLOCK_NODE_NAME } from "./alert-block-name"

/** @aiusage Use the canonical callout attributes, supported variants and normalization functions; do not invent new stored values. */
export const ALERT_BLOCK_VARIANTS = [
  "default",
  "info",
  "success",
  "warning",
  "destructive",
] as const satisfies readonly AlertVariant[]

/** @aiusage Use the canonical callout attributes, supported variants and normalization functions; do not invent new stored values. */
export const DEFAULT_ALERT_BLOCK_TITLE = "Docs Note"
/** @aiusage Use the canonical callout attributes, supported variants and normalization functions; do not invent new stored values. */
export const DEFAULT_ALERT_BLOCK_BODY =
  "Use this block to call out important information directly in the article."
/** @aiusage Use the canonical callout attributes, supported variants and normalization functions; do not invent new stored values. */
export const DEFAULT_ALERT_BLOCK_VARIANT: AlertVariant = "info"

export interface AlertBlockAttrs {
  title?: string
  body?: string
  variant?: AlertVariant
}

/** @aiusage Use the canonical callout attributes, supported variants and normalization functions; do not invent new stored values. */
export function normalizeAlertBlockAttrs(attrs: Record<string, unknown>): Required<AlertBlockAttrs> {
  return {
    title: typeof attrs.title === "string" ? attrs.title : DEFAULT_ALERT_BLOCK_TITLE,
    body: typeof attrs.body === "string" ? attrs.body : DEFAULT_ALERT_BLOCK_BODY,
    variant: normalizeAlertBlockVariant(attrs.variant),
  };
}

/** @aiusage Use the canonical callout attributes, supported variants and normalization functions; do not invent new stored values. */
export function normalizeAlertBlockVariant(value: unknown): AlertVariant {
  const variant = typeof value === "string" ? value.trim().toLowerCase() : "";
  return ALERT_BLOCK_VARIANTS.includes(variant as AlertVariant)
    ? variant as AlertVariant
    : DEFAULT_ALERT_BLOCK_VARIANT;
}
