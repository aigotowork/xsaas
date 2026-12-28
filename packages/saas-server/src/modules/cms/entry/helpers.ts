import type { CmsEntry } from "@xsaas/saas-server/modules/cms/model/index.ts";
import type { cmsConfig } from "@xsaas/app/config/cms-collections.ts";
import { CMS_ENTRY_STATUS, type CmsEntryStatus } from "@xsaas/saas-server/modules/cms/model/index.ts";
import { CMS_SEO_DESCRIPTION_MAX_LENGTH } from "@xsaas/app/config/constants.ts";

import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";

import type { z } from "@xsaas/saas-server/contracts/validation.ts";

export function validateEntryFields({ fields, collection }: {
  fields: unknown;
  collection: typeof cmsConfig.collections[keyof typeof cmsConfig.collections];
}): Record<string, unknown> | undefined {
  if (!("fieldsSchema" in collection) || !collection.fieldsSchema) {
    // No schema to validate against — pass through what the caller sent. Collections
    // define fields via object schemas, so a defined value is an object by contract.
    return fields as Record<string, unknown> | undefined;
  }

  const parseResult = collection.fieldsSchema.safeParse(fields);
  if (!parseResult.success) {
    throw new ActionError(
      "INPUT_PARSE_ERROR",
      `Invalid fields: ${parseResult.error.issues.map(formatZodIssue).join(", ")}`
    );
  }

  return parseResult.data;
}

function formatZodIssue(issue: z.ZodIssue): string {
      const path = issue.path.join(".");

  return path ? `${path}: ${issue.message}` : issue.message;
}

export function validateSeoDescription(seoDescription: string | null | undefined): void {
  if (seoDescription && seoDescription.length > CMS_SEO_DESCRIPTION_MAX_LENGTH) {
    throw new Error(`SEO description exceeds maximum length of ${CMS_SEO_DESCRIPTION_MAX_LENGTH} characters (got ${seoDescription.length})`);
  }
}

/** @aiPurpose Resolve a creation or update's publication date. @aiUsage Pass the stored entry for updates so omitted dates preserve history while cancelled plans write null. */
export function handlePublishedAt({ status, publishedAt, existingEntry, now }: {
  status: CmsEntryStatus;
  now: Date;
  publishedAt?: Date;
  existingEntry?: Pick<CmsEntry, "status" | "publishedAt">;
}): Date | null | undefined {
  if (existingEntry) {
    // A scheduled date is a plan, not publication history; cancelling it must survive a reload.
    if (existingEntry.status === CMS_ENTRY_STATUS.SCHEDULED
      && (status === CMS_ENTRY_STATUS.DRAFT || status === CMS_ENTRY_STATUS.ARCHIVED)) {
      return null;
    }
    if (publishedAt === undefined && status === existingEntry.status) {
      return undefined;
    }
  }

  if (status === CMS_ENTRY_STATUS.PUBLISHED && !publishedAt && !existingEntry?.publishedAt) {
    // Auto-set publishedAt to now for published entries
    return now;
  }

  if (status === CMS_ENTRY_STATUS.SCHEDULED) {
    if (!publishedAt) {
      throw new Error("publishedAt is required for scheduled entries");
    }
    if (publishedAt <= now) {
      throw new Error("publishedAt must be in the future for scheduled entries");
    }
  }

  return publishedAt;
}

