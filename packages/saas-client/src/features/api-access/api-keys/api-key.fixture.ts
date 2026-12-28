/** @aiPurpose Supply deterministic public credential metadata and wire delivery without real secrets or persistence. */
import type { PublicApiKeySummary } from "@xsaas/saas-server/modules/api-keys/index.ts";
import type { z } from "@xsaas/saas-server/contracts/validation.ts";
import type { apiKeySchema } from "@xsaas/saas-server/modules/api/schemas/api-keys.schema.ts";

/** @aiPurpose Describe a native account credential for component previews. @aiUsage Dates remain native here; use apiKeyDeliveryFixture for Action responses. */
export const apiKeyFixture: PublicApiKeySummary = {
  id: "preview-api-key",
  name: "Reporting automation",
  keyPrefix: "preview_",
  last4: "1234",
  scopes: ["members:read"],
  teamId: null,
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
  lastUsedAt: null,
  expiresAt: null,
};

/** @aiPurpose Represent the generated Action's serialized credential shape. @aiUsage Never substitute native Date metadata for this wire response. */
export const apiKeyDeliveryFixture = {
  ...apiKeyFixture,
  createdAt: apiKeyFixture.createdAt.toISOString(),
  lastUsedAt: null,
  expiresAt: null,
} satisfies z.output<typeof apiKeySchema>;

/** @aiPurpose Identify a clearly synthetic one-time secret in browser scenarios. @aiUsage Only fixture Action responses and ephemeral delivery stories may interpolate it. */
export const apiKeySecretFixture = "preview-only-secret-not-a-credential";
