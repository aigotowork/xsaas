/** @aiPurpose Substitute only generated content Actions in the isolated Storybook host. */
import { fn } from "storybook/test";
import type * as ContentActions from "@xsaas/app/generated/browser/content.ts";

const refusal = { serverError: { code: "SCENARIO_REFUSAL", message: "Scenario service unavailable" } };

export const checkAdminSeoPagesAction = fn<typeof ContentActions.checkAdminSeoPagesAction>().mockResolvedValue(refusal);
export const checkAdminSeoSitemapAction = fn<typeof ContentActions.checkAdminSeoSitemapAction>().mockResolvedValue(refusal);
export const searchDocsAction = fn<typeof ContentActions.searchDocsAction>().mockResolvedValue({ data: { results: [] } });
