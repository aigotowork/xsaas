/** @aiPurpose Compose the product wordmark with its managed brand artwork. */
import { SITE_NAME } from "@xsaas/app/config/constants.ts";
import { cn } from "@xsaas/ui/lib/utils.ts";
import { ProductBrandMark } from "@xsaas/ui/assets/families/brand.ts";

/**
 * @aiPurpose Compose the managed product mark and canonical site name.
 * @aiUsage Use for a horizontal wordmark; the adjacent name supplies the decorative mark's accessible meaning.
 * Horizontal lockup: mark plus wordmark. The mark is decorative here because the wordmark next to
 * it already names the product to a screen reader.
 */
export function LogoLockup({ className }: { className?: string }) {
  return (
    <span className={cn("flex items-center gap-2 font-bold", className)}>
      <ProductBrandMark className="h-6 w-6 shrink-0" />
      {SITE_NAME}
    </span>
  );
}
