/** @aiPurpose Reset only registered preview effects before each scene configures its native-shaped fixtures. */
import { isMockFunction } from "storybook/test";
import * as workspace from "./actions";
import * as cms from "@xsaas/saas-admin/features/cms/_components/scenarios/cms-actions.mock.ts";
import * as content from "@xsaas/saas-admin/features/seo/_components/seo-actions.mock.ts";
import * as preferences from "./preferences";
import * as adminBilling from "@xsaas/saas-admin/features/billing/_components/scenarios/admin-billing.actions.preview.ts";
import * as adminPromotions from "@xsaas/saas-admin/features/promotions/_components/scenarios/admin-promotions.actions.preview.ts";
import * as billing from "@xsaas/saas-client/features/dashboard/teams/[teamSlug]/billing/_components/billing-actions.preview.ts";
import * as admin from "@xsaas/saas-admin/features/_components/scenarios/admin-actions.preview.ts";
import * as adminTeams from "@xsaas/saas-admin/features/_components/teams/team-billing.actions.preview.ts";
import { resetAdminRuntime } from "@xsaas/saas-admin/features/_components/scenarios/admin-runtime.preview.ts";
import { resetAuthClient } from "./auth-client";
import { resetStudioBff } from "./studio-bff";
import { resetBrowserTagPreview } from "./google-tag";

/** @aiPurpose Clear call history, queued responses and implementations without touching unrelated scene spies. @aiUsage Preview beforeEach runs before the scene's own beforeEach. */
export function resetStorybookEffects() {
  for (const effects of [workspace, cms, content, preferences, adminBilling, adminPromotions, adminTeams, billing, admin]) {
    for (const action of Object.values(effects)) {
      if (isMockFunction(action)) {
        action.mockReset().mockResolvedValue({ serverError: { code: "SCENARIO_REFUSAL", message: "Configure this Action result in story beforeEach" } });
      }
    }
  }
  resetAuthClient();
  resetAdminRuntime();
  resetStudioBff();
  resetBrowserTagPreview();
}
