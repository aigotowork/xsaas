/** @aiPurpose Authorize staff Promotion operations and delegate rules to native domain services. */
import "server-only";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import type { z } from "@xsaas/saas-server/contracts/validation.ts";
import { adminPromotionCodeBatchCreateSchema, adminPromotionCodeBatchListSchema } from "@xsaas/saas-server/modules/promotion/schemas/promotion-admin.ts";
import type { adminPromotionCreateSchema, adminPromotionUpdateSchema, adminPromotionPublishSchema, adminPromotionStateSchema, adminPromotionGetSchema, adminPromotionListSchema, adminPromotionPreviewSchema, adminPromotionRewardsListSchema, adminPromotionRewardRetrySchema, adminPromotionResourcePrepareSchema, adminPromotionResourceImportSchema, adminPromotionResourceOperationSchema, adminPromotionResourceListSchema, adminPromotionCodeBatchGetSchema, adminPromotionCodeGetSchema, adminPromotionCodeListSchema, adminPromotionResourceContextSchema } from "@xsaas/saas-server/modules/promotion/schemas/promotion-admin.ts";

import type { PromotionAdministration } from "./contracts";
import type { PromotionAdminDependencies } from "./ports";

/** @aiPurpose Bind live staff identity without App Router request globals. @aiUsage API passes its authenticated principal; server actions pass their session userId. */
export function createPromotionAdminService({ actorId, identity, campaigns, rewards, codes, resources, resourceStore, resourceContext }: PromotionAdminDependencies): PromotionAdministration {

  async function authorized<T>(run: () => Promise<T>): Promise<T> {
    if (!(await identity.isLiveAdmin({ userId: actorId }))) {
      throw new ActionError("FORBIDDEN", { key: "Client.Errors.notAuthorized" });
    }
    return run();
  }

  return {
    listCampaigns: (input: z.output<typeof adminPromotionListSchema>) => authorized(() => campaigns.list(input)),
    getCampaign: (input: z.output<typeof adminPromotionGetSchema>) => authorized(() => campaigns.get(input)),
    previewDraft: (input: z.output<typeof adminPromotionPreviewSchema>) => authorized(() => campaigns.previewDraft({ terms: input.terms })),
    createDraft: (input: z.output<typeof adminPromotionCreateSchema>) => authorized(() => campaigns.createDraft({ terms: input.terms })),
    updateDraft: (input: z.output<typeof adminPromotionUpdateSchema>) => authorized(() => campaigns.updateDraft({ campaignId: input.campaignId, expectedVersion: input.expectedVersion, terms: input.terms })),
    publish: (input: z.output<typeof adminPromotionPublishSchema>) => authorized(() => campaigns.publish({ campaignId: input.campaignId, expectedVersion: input.expectedVersion })),
    setState: (input: z.output<typeof adminPromotionStateSchema>) => authorized(() => campaigns.setState({ campaignId: input.campaignId, state: input.state })),
    listRewards: (input: z.output<typeof adminPromotionRewardsListSchema>) => authorized(async () => {
      return rewards().list(input);
    }),
    retryReward: (input: z.output<typeof adminPromotionRewardRetrySchema>) => authorized(async () => {
      return rewards().retry(input);
    }),
    prepareResource: (input: z.output<typeof adminPromotionResourcePrepareSchema>) => authorized(async () => (await resources()).prepare(input)),
    createResource: (input: z.output<typeof adminPromotionResourcePrepareSchema>) => authorized(async () => (await resources()).create(input)),
    importResource: (input: z.output<typeof adminPromotionResourceImportSchema>) => authorized(async () => (await resources()).import(input)),
    getResource: (input: z.output<typeof adminPromotionResourceOperationSchema>) => authorized(async () => resourceStore().get(input)),
    listResources: (input: z.output<typeof adminPromotionResourceListSchema>) => authorized(async () => resourceStore().list(input)),
    disableResource: (input: z.output<typeof adminPromotionResourceOperationSchema>) => authorized(async () => (await resources()).disable(input)),
    syncResource: (input: z.output<typeof adminPromotionResourceOperationSchema>) => authorized(async () => (await resources()).sync(input)),
    recoverResource: (input: z.output<typeof adminPromotionResourceOperationSchema>) => authorized(async () => (await resources()).recover(input)),
    readResourceContext: (input: z.output<typeof adminPromotionResourceContextSchema>) => authorized(async () => {
      return resourceContext(input);
    }),
    createCodeBatch: (input: z.output<typeof adminPromotionCodeBatchCreateSchema>) => authorized(async () => codes().createBatch({ actorUserId: actorId, command: adminPromotionCodeBatchCreateSchema.parse(input) })),
    getCodeBatch: (input: z.output<typeof adminPromotionCodeBatchGetSchema>) => authorized(async () => codes().getBatch(input)),
    getCode: (input: z.output<typeof adminPromotionCodeGetSchema>) => authorized(async () => codes().getCode(input)),
    listCodeBatches: (input: z.output<typeof adminPromotionCodeBatchListSchema>) => authorized(async () => {
      const { requestKey, campaignId, page } = adminPromotionCodeBatchListSchema.parse(input);
      return codes().listBatches({ campaignId, page, issuance: requestKey === undefined ? undefined : { actorUserId: actorId, requestKey } });
    }),
    listCodes: (input: z.output<typeof adminPromotionCodeListSchema>) => authorized(async () => codes().listCodes(input)),
    disableCodeBatch: (input: z.output<typeof adminPromotionCodeBatchGetSchema>) => authorized(async () => codes().disableBatch({ batchId: input.batchId })),
    disableCode: (input: z.output<typeof adminPromotionCodeGetSchema>) => authorized(async () => codes().disableCode({ codeId: input.codeId })),
  };
}
