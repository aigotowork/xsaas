import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";
import { loadConfigFromFile } from "vite";

test("Vite config bundling loads the real fixture lifecycle without the Worker dispatch graph", async () => {
  const root = await mkdtemp(join(tmpdir(), "promotion-config-source-"));
  try {
    const path = join(root, "vite.config.mts");
    const lifecycle = fileURLToPath(new URL("./lifecycle.mjs", import.meta.url));
    await writeFile(path, `import { loadSandboxRenewalFixture } from ${JSON.stringify(lifecycle)};
export default { sandboxFixtureLoader: loadSandboxRenewalFixture };
`);
    const loaded = await loadConfigFromFile({ command: "build", mode: "test" }, path, root);
    expect(typeof loaded?.config.sandboxFixtureLoader).toBe("function");
    expect(loaded?.dependencies).toContain(lifecycle);
    expect(loaded?.dependencies.some((name) => name.endsWith("/overlay/source.ts"))).toBe(true);
    expect(loaded?.dependencies.filter((name) => /\/packages\/(?:saas-server|saas-cloudflare|saas-vinext)\//.test(name) || name.endsWith("/native-clock.ts")
      || name.endsWith("/overlay.ts"))).toEqual([]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
