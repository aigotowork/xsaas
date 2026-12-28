import "server-only";
import { env } from "cloudflare:workers";
import { getServerConfig } from "@xsaas/app/config/server.ts";
import { runAiText } from "@xsaas/saas-server/modules/ai/index.ts";
import { createCmsTranslationService, createCmsSeoGenerator, type CmsTranslationService } from "@xsaas/saas-server/modules/cms/translation/index.ts";
import { createCmsIconService, type CmsIconService } from "@xsaas/saas-server/modules/cms/icons/index.ts";
async function readAi() {
  return env.AI ? { generate: (input: { prompt: string; maxTokens?: number }) => runAiText({ AI: env.AI, ...input }) } : null;
}
export function createApplicationCmsTranslationService(): CmsTranslationService {
  return { ...createCmsTranslationService({ ai: readAi }), ...createCmsSeoGenerator({ ai: readAi }) };
}
export function createApplicationCmsIconService(): CmsIconService {
  return createCmsIconService({
    fetchIconify({ path, init }) {
      const origin = getServerConfig().cms.iconifyApiOrigin;
      if (!origin) {
        throw new Error("ICONIFY_API_ORIGIN must be a valid service origin.");
      }
      return fetch(`${origin}${path}`, init);
    },
    cache: {
      read: ({ key }) => env.KV_STORE.get(key, "json"),
      async write({ key, groups, ttlSeconds }) {
        await env.KV_STORE.put(key, JSON.stringify(groups), { expirationTtl: ttlSeconds });
      },
    },
  });
}
