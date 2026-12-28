/** @aiPurpose Format CMS media sizes with the active locale and binary scaling. */
import type { Locale } from "@xsaas/app/config/i18n/config.ts";

const FILE_SIZE_UNITS = ["byte", "kilobyte", "megabyte", "gigabyte"] as const;
const FILE_SIZE_BASE = 1024;

/**
 * @aiPurpose Keep file size units and numbers localized across CMS media screens.
 * @aiUsage Pass the byte count and the current request locale.
 */
export function formatFileSize({ bytes, locale }: { bytes: number; locale: Locale }): string {
  const unitIndex = bytes === 0
    ? 0
    : Math.min(Math.floor(Math.log(bytes) / Math.log(FILE_SIZE_BASE)), FILE_SIZE_UNITS.length - 1);

  return new Intl.NumberFormat(locale, {
    style: "unit",
    unit: FILE_SIZE_UNITS[unitIndex],
    unitDisplay: "short",
    maximumFractionDigits: 2,
  }).format(bytes / Math.pow(FILE_SIZE_BASE, unitIndex));
}
