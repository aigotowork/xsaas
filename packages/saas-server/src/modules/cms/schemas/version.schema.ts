import { z } from "@xsaas/saas-server/contracts/validation.ts";
import { idField } from "@xsaas/saas-server/contracts/schemas/fields.ts";

export const cmsEntryVersionListSchema = z.object({
  entryId: idField(),
});

export const cmsEntryVersionRefSchema = z.object({
  entryId: idField(),
  versionId: idField(),
});
