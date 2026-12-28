/** @aiPurpose Isolate native Sandbox staff/customer key issuance and revocation before any provider journey. */
import { expect, test } from "vitest";
import { chromium } from "playwright";
import * as staffSdk from "../../clients/admin-sdk/src/index";
import * as customerSdk from "../../clients/sdk/src/index";
import { getE2ERuntimeEnv, scaleE2ETimeout } from "./e2e-environment.mjs";
import { queryLocalD1, sqlStringLiteral } from "./local-wrangler-state";
import { createNativeSandboxKey, endSandboxReferralJourney, type SandboxReferralSetup } from "./promotion-sandbox-referral";
import { createPromotionBrowserActor } from "./promotion-workflow-helpers";

const baseUrl = getE2ERuntimeEnv().E2E_BASE_URL;

test("native Sandbox keys retain exact staff/customer grants and revoke the original credentials without a provider", async () => {
  const browser = await chromium.launch({ headless: true });
  const pageErrors: string[] = [];
  const failures: unknown[] = [];
  let setup: SandboxReferralSetup | undefined;
  let originalIds: string[] = [];
  let staff: staffSdk.Client | undefined;
  let customer: customerSdk.Client | undefined;
  let phase = "prepare_actors";
  try {
    const operator = await createPromotionBrowserActor({ browser, role: "admin" });
    const referrer = await createPromotionBrowserActor({ browser });
    for (const actor of [operator, referrer]) {
      actor.page.on("pageerror", (error) => pageErrors.push(error.name));
    }
    const keyName = "sandbox-key-browser-" + crypto.randomUUID();
    setup = { operator, referrer, keyName };
    phase = "create_admin_key";
    staff = staffSdk.createApiClient({ baseUrl, token: await createNativeSandboxKey({ page: operator.page, name: keyName, kind: "admin" }) });
    console.info("Native Sandbox key checkpoint: admin issued, persisted, admitted and dismissed");
    phase = "create_public_key";
    customer = customerSdk.createApiClient({ baseUrl, token: await createNativeSandboxKey({ page: referrer.page, name: keyName, kind: "public" }) });
    console.info("Native Sandbox key checkpoint: customer issued, persisted, admitted and dismissed");
    phase = "assert_original_owners";
    const rows: { id: string; userId: string }[] = JSON.parse(await queryLocalD1({
      sql: "SELECT json_group_array(json_object('id',id,'userId',userId)) FROM api_key WHERE name=" + sqlStringLiteral(keyName),
    }));
    expect(rows).toHaveLength(2);
    expect(rows.map((row) => row.userId).toSorted()).toEqual([operator.userId, referrer.userId].toSorted());
    originalIds = rows.map((row) => row.id);
    console.info("Native Sandbox key checkpoint: original owners verified", JSON.stringify(rows));
  } catch (error) {
    failures.push(new Error("sandbox_key_browser_primary_failed:" + phase, { cause: error }));
  } finally {
    if (setup) {
      await endSandboxReferralJourney({ journey: setup }).catch((error: unknown) => {
        failures.push(new Error("sandbox_key_browser_cleanup_failed", { cause: error }));
      });
    }
    try {
      if (originalIds.length > 0) {
        expect(await queryLocalD1({ sql: "SELECT COUNT(*) FROM api_key WHERE id IN ("
          + originalIds.map(sqlStringLiteral).join(",") + ") AND revokedAt IS NULL" })).toBe("0");
      }
    } catch (error) {
      failures.push(new Error("sandbox_key_browser_original_revocation_failed", { cause: error }));
    }
    if (staff) {
      try {
        const denied = await staffSdk.adminListPromotionCampaigns({ client: staff, query: { limit: 1 }, throwOnError: false });
        expect(denied.response?.status).toBe(401);
      } catch (error) {
        failures.push(new Error("sandbox_key_browser_revoked_admin_admission_failed", { cause: error }));
      }
    }
    if (customer) {
      try {
        const denied = await customerSdk.getCredential({ client: customer, throwOnError: false });
        expect(denied.response?.status).toBe(401);
      } catch (error) {
        failures.push(new Error("sandbox_key_browser_revoked_public_admission_failed", { cause: error }));
      }
    }
    if (pageErrors.length > 0) {
      failures.push(new Error("sandbox_key_browser_page_errors:" + pageErrors.join(",")));
    }
    await browser.close().catch((error: unknown) => failures.push(error));
  }
  if (failures.length > 0) {
    throw new AggregateError(failures, "sandbox_key_browser_primary_or_cleanup_failed");
  }
  console.info("Native Sandbox key checkpoint: original credentials revoked and both SDK requests denied");
}, scaleE2ETimeout(90_000));
