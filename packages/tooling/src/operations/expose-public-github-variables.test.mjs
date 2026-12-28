import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";

import { CONFIG_VARIABLE_DEFINITIONS } from "@xsaas/app/config/definitions.ts";

test("passes declared build capabilities to CI without exposing deploy credentials or runtime switches", () => {
  const directory = mkdtempSync(join(tmpdir(), "site-build-environment-"));
  const output = join(directory, "github-env");
  const variables = Object.fromEntries(CONFIG_VARIABLE_DEFINITIONS.map((definition) => [definition.name, `fixture-${definition.name}`]));
  variables.NEXT_PUBLIC_FORK_BRAND = "fixture-brand";
  variables.UNDECLARED_SECRET = "fixture-secret";

  try {
    execFileSync(process.execPath, [fileURLToPath(new URL("./expose-public-github-variables.mjs", import.meta.url))], {
      env: { ...process.env, XSAAS_APP: "starter", GITHUB_ENV: output, GITHUB_VARIABLES_JSON: JSON.stringify(variables) },
    });
    const emitted = readFileSync(output, "utf8");
    expect(emitted).toContain("FEATURE_CMS_ENABLED<<");
    expect(emitted).toContain("FEATURE_SEO_INDEXING_ENABLED<<");
    expect(emitted).toContain("NEXT_PUBLIC_FORK_BRAND<<");
    expect(emitted).not.toContain("FEATURE_GOOGLE_LOGIN_ENABLED<<");
    expect(emitted).not.toContain("UNDECLARED_SECRET");
    for (const definition of CONFIG_VARIABLE_DEFINITIONS.filter((definition) => definition.sensitive)) {
      expect(emitted).not.toContain(`${definition.name}<<`);
    }
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
