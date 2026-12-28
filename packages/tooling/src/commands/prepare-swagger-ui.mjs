import { resolveApplicationContext } from "../application/context.mjs";
/** @aiPurpose Copy pinned Swagger browser assets and their notices without bundling server code. */
import { copyFile, mkdir, readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";

const SWAGGER_UI_VERSION = "5.34.1";
const ASSETS = [
  "swagger-ui-bundle.js",
  "swagger-ui-bundle.js.LICENSE.txt",
  "swagger-ui.css",
  "LICENSE",
  "NOTICE",
];
const application = resolveApplicationContext();
const destination = path.join(application.publicRoot, "swagger-ui/vendor");

async function prepareSwaggerUi() {
  const require = createRequire(import.meta.url);
  const packagePath = require.resolve("swagger-ui-dist/package.json");
  const installed = JSON.parse(await readFile(packagePath, "utf8"));
  if (installed.version !== SWAGGER_UI_VERSION) {
    throw new Error(`Expected swagger-ui-dist@${SWAGGER_UI_VERSION}; found ${installed.version}. Review docs/api/reference-ui.md before upgrading.`);
  }

  await mkdir(destination, { recursive: true });
  for (const asset of ASSETS) {
    await copyFile(path.join(path.dirname(packagePath), asset), path.join(destination, asset));
  }
  process.stdout.write(`Prepared swagger-ui-dist@${SWAGGER_UI_VERSION} in public/swagger-ui/vendor\n`);
}

try {
  await prepareSwaggerUi();
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
}
