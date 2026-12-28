/// <reference types="@cloudflare/vitest-plugin/types" />
import { env } from "cloudflare:workers";
import { expect, test } from "vitest";

test("the selected application's migrated D1 and co-bound KV use the real local resources", async () => {
  const tables = await env.D1_DB.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all<{ name: string }>();
  expect(tables.success).toBe(true);
  expect(tables.results.length).toBeGreaterThan(0);
  const key = `verification:${crypto.randomUUID()}`;
  try {
    await env.KV_STORE.put(key, "selected-resource", { expirationTtl: 60 });
    expect(await env.OAUTH_KV.get(key)).toBe("selected-resource");
  } finally {
    await env.KV_STORE.delete(key);
  }
});
