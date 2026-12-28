/** @aiPurpose Verify Promotion transport contracts generate separate public and staff documents. */
import { OpenAPIGenerator } from "@orpc/openapi";
import { ZodToJsonSchemaConverter } from "@orpc/zod/zod4";
import { expect, test } from "vitest";
import { readFileSync } from "node:fs";
import { promotionContract } from "./public/promotion";
import { adminPromotionContract } from "./admin/promotion";
import { promotionReferralPaymentRuleSchema, promotionRuleSchema } from "@xsaas/saas-server/modules/promotion/schemas/campaign.ts";
import { adminPromotionCodeBatchCreateSchema, adminPromotionResourceTermsSchema } from "@xsaas/saas-server/modules/promotion/schemas/promotion-admin.ts";

test("customer promotion credentials never name a staff operation or trusted fact mutation", () => {
  const operations = Object.values(promotionContract);
  expect(operations).toHaveLength(6);
  for (const operation of operations) {
    const { meta, route } = operation["~orpc"];
    expect(meta.audience).toBe("account");
    expect(["promotion:read", "promotion:write"]).toContain(meta.scope);
    expect(route.path).not.toContain("/admin/");
  }
  for (const operation of Object.values(adminPromotionContract)) {
    expect(["admin:read", "admin:write"]).toContain(operation["~orpc"].meta.scope);
  }
});

test("all Promotion schemas convert into distinct OpenAPI documents without service imports", async () => {
  const generator = new OpenAPIGenerator({ schemaConverters: [new ZodToJsonSchemaConverter()] });
  const [customer, staff] = await Promise.all([
    generator.generate(promotionContract, { info: { title: "Customer", version: "1" } }),
    generator.generate(adminPromotionContract, { info: { title: "Staff", version: "1" } }),
  ]);
  expect(Object.keys(customer.paths ?? {})).toHaveLength(6);
  expect(Object.keys(customer.paths ?? {}).every((path) => !path.includes("/admin/"))).toBe(true);
  expect(Object.keys(staff.paths ?? {}).every((path) => path.includes("/admin/"))).toBe(true);
  expect(JSON.stringify(customer)).not.toContain("adminPreparePromotionResource");
  expect(JSON.stringify(customer)).not.toContain("providerIdempotencyKey");
  expect(JSON.stringify(staff)).toContain("adminRecoverPromotionResource");
});

test("operator playbook examples use the supported native fields and finite limits", () => {
  const source = readFileSync(new URL("../../../../docs/promotion/surfaces.md", import.meta.url), "utf8");
  const examples = [...source.matchAll(/```json\n([\s\S]*?)\n```/g)].map((match): unknown => JSON.parse(match[1] ?? "null"));
  expect(examples).toHaveLength(6);
  const schemas = [promotionRuleSchema, promotionRuleSchema, adminPromotionCodeBatchCreateSchema,
    adminPromotionResourceTermsSchema, adminPromotionResourceTermsSchema, promotionReferralPaymentRuleSchema];
  for (const [index, schema] of schemas.entries()) {
    expect(schema.safeParse(examples[index]).success, `playbook example ${index + 1}`).toBe(true);
  }
});
