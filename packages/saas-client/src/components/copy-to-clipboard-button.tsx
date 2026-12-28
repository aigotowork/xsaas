"use client";

import { ConfirmIcon as Check, CopyIcon as Copy } from "@xsaas/ui/assets/families/icons/actions.ts";

import { useCopyToClipboard } from "@xsaas/saas-client/hooks/use-copy-to-clipboard.ts";
import { Button } from "@xsaas/ui/components/actions/button.tsx";
import { cn } from "@xsaas/ui/lib/utils.ts";

// Icon-only copy affordance for snippets, endpoint URLs, and other one-value blocks. The label is
// only ever an accessible name, so callers pass copy already translated in their own namespace.
/** @aiPurpose Copy caller-supplied content with readable completion feedback.
 * @aiUsage Supply localized success and failure labels; keep credential disclosure with the caller. */
export function CopyToClipboardButton({
  value,
  label,
  className,
}: {
  value: string;
  label: string;
  className?: string;
}) {
  const { copy, hasCopied } = useCopyToClipboard();

  return (
    <Button
      type="button"
      size="sm"
      variant="ghost"
      onClick={() => copy(value)}
      aria-label={label}
      className={cn("shrink-0 text-muted-foreground hover:text-foreground", className)}
    >
      {hasCopied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
    </Button>
  );
}
