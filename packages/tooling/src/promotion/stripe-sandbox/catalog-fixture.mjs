import { mkdir, open, readFile, realpath, rename, rm, writeFile } from "node:fs/promises";
import { dirname, relative, resolve, sep } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { resolveApplicationContext } from "../../application/context.mjs";
import {
  createStripeSandboxClient,
  STRIPE_SANDBOX_API_VERSION,
  verifyProviderPrice,
} from "./manifest.mjs";

const application = resolveApplicationContext({ root: fileURLToPath(new URL("../../../../../", import.meta.url)) });
const SOURCE_ROOT = application.repoRoot;
const SOURCE_PRODUCT_REF = { id: "credits-500", revision: 1 };
const SOURCE_PACKAGE_REF = { id: "credits-500-entitlements", revision: 1 };

async function main() {
  const options = parseOptions({ argv: process.argv.slice(2) });
  requireOptIn();
  const isolationDir = await assertIsolatedRoot({ value: options.isolationDir });
  const target = resolveApplicationContext({ app: application.id, root: isolationDir });
  if (options.mode === "cleanup") {
    await cleanupFixture({ isolationDir, target, runId: options.runId });
    process.stdout.write(`Removed isolated Catalog fixture for ${options.runId}.\n`);
    return;
  }
  if (!options.priceId || !options.inputFile) {
    fail({ code: "prepare_requires_price_and_input_file" });
  }
  if (await pathExists({ path: options.inputFile })) {
    fail({ code: "browser_input_already_exists" });
  }
  const expectedAccountId = process.env.PROMOTION_STRIPE_SANDBOX_EXPECTED_ACCOUNT;
  const stripe = createStripeSandboxClient({ expectedAccountId });
  const providerPrice = await verifyProviderPrice({ stripe, expectedAccountId, priceId: options.priceId });
  const { interval, sourceProduct } = await readFixtureProduct({ options, providerPrice });
  const runId = options.runId;
  const fixtureProductId = `promotion-sandbox-${runId}-${options.kind === "one_time" ? "one-time" : "subscription"}`;
  const productRef = { id: fixtureProductId, revision: 1 };
  const definitionPath = `products/${productRef.id}/${productRef.revision}.json`;
  const product = {
    ...sourceProduct,
    id: productRef.id,
    revision: productRef.revision,
    name: `Promotion sandbox ${options.kind.replaceAll("_", " ")} verification`,
    kind: options.kind,
    price: { amountMinor: providerPrice.amountMinor, currency: providerPrice.currency,
      ...(interval === null ? {} : { interval }) },
    packages: [SOURCE_PACKAGE_REF],
    maximumQuantity: options.kind === "subscription" ? 1 : sourceProduct.maximumQuantity,
  };
  const binding = {
    provider: "stripe",
    accountId: expectedAccountId,
    mode: "test",
    productRef,
    productId: providerPrice.productId,
    priceId: providerPrice.priceId,
    verifiedPrice: { amountMinor: providerPrice.amountMinor, currency: providerPrice.currency,
      ...(interval === null ? {} : { interval }) },
  };
  const catalogPath = resolve(target.catalogRoot, "manifest.json");
  const bindingsPath = resolve(target.appRoot, "catalog-bindings/stripe.json");
  const productPath = resolve(target.catalogRoot, definitionPath);
  const markerPath = fixtureMarkerPath({ isolationDir, runId });
  const [catalog, bindings] = await Promise.all([
    readJson({ path: catalogPath }),
    readJson({ path: bindingsPath }),
  ]);
  const releaseId = `promotion-sandbox-${runId}`;
  const saleId = `promotion-sandbox-${runId}`;
  await assertFixtureAvailable({ markerPath, productPath, catalog, bindings, releaseId, saleId, productRef, expectedAccountId, providerPrice });
  const input = {
    runId,
    accountId: expectedAccountId,
    mode: "test",
    apiVersion: STRIPE_SANDBOX_API_VERSION,
    product: {
      ...productRef,
      kind: options.kind,
      productId: providerPrice.productId,
      priceId: providerPrice.priceId,
      amountMinor: providerPrice.amountMinor,
      currency: providerPrice.currency,
      interval,
    },
  };
  const marker = {
    schemaVersion: 1,
    runId,
    accountId: expectedAccountId,
    mode: "test",
    productPath: definitionPath,
    product,
    binding,
    release: { id: releaseId, definitions: [definitionPath] },
    sale: { id: saleId, product: productRef },
  };
  const nextCatalog = {
    ...catalog,
    releases: [...catalog.releases, marker.release],
    sales: [...catalog.sales, marker.sale],
  };
  const nextBindings = [...bindings, binding];
  await writeFixture({ isolationDir, catalogPath, bindingsPath, productPath, markerPath, nextCatalog, nextBindings, marker });
  await writePrivateJson({ path: options.inputFile, value: input });
  process.stdout.write(`Prepared isolated test sale ${productRef.id}@${productRef.revision} in ${isolationDir}.\n`);
  process.stdout.write(`Verified test account ${expectedAccountId}, product ${providerPrice.productId}, Price ${providerPrice.priceId}, ${providerPrice.amountMinor} ${providerPrice.currency}.\n`);
  process.stdout.write(`Browser input: ${resolve(options.inputFile)}\n`);
}

async function readFixtureProduct({ options, providerPrice }) {
  const interval = options.kind === "subscription" ? providerPrice.interval : null;
  if ((options.kind === "one_time" && (providerPrice.interval !== null || providerPrice.amountMinor !== 500 || providerPrice.currency !== "usd"))
    || (options.kind === "subscription" && interval !== "month" && interval !== "year")) {
    fail({ code: "price_kind_or_rounding_fixture_mismatch" });
  }
  const sourceRoot = resolve(options.sourceRoot ?? SOURCE_ROOT);
  const source = resolveApplicationContext({ app: application.id, root: sourceRoot });
  const sourceProduct = await readJson({ path: resolve(source.catalogRoot, `products/${SOURCE_PRODUCT_REF.id}/${SOURCE_PRODUCT_REF.revision}.json`) });
  if (sourceProduct.kind !== "one_time" || sourceProduct.packages?.length !== 1
    || sourceProduct.packages[0].id !== SOURCE_PACKAGE_REF.id || sourceProduct.packages[0].revision !== SOURCE_PACKAGE_REF.revision) {
    fail({ code: "fixed_credit_package_source_mismatch" });
  }
  return { interval, sourceProduct };
}

async function assertFixtureAvailable({ markerPath, productPath, catalog, bindings, releaseId, saleId, productRef, expectedAccountId, providerPrice }) {
  if (await pathExists({ path: markerPath }) || await pathExists({ path: productPath })
    || catalog.releases.some((release) => release.id === releaseId)
    || catalog.sales.some((sale) => sale.id === saleId || sameReference({ first: sale.product, second: productRef }))
    || bindings.some((item) => item.accountId === expectedAccountId && item.mode === "test"
      && (item.priceId === providerPrice.priceId || sameReference({ first: item.productRef, second: productRef })))) {
    fail({ code: "fixture_identity_already_exists" });
  }
}

async function writeFixture({ isolationDir, catalogPath, bindingsPath, productPath, markerPath, nextCatalog, nextBindings, marker }) {
  if (!isInside({ parent: isolationDir, child: productPath })) {
    fail({ code: "fixture_path_escape" });
  }
  const original = await Promise.all([readFile(catalogPath, "utf8"), readFile(bindingsPath, "utf8")]);
  await mkdir(dirname(productPath), { recursive: true });
  try {
    await writeJson({ path: productPath, value: marker.product, exclusive: true });
    await writeJson({ path: catalogPath, value: nextCatalog });
    await writeJson({ path: bindingsPath, value: nextBindings });
    await writePrivateJson({ path: markerPath, value: marker, exclusive: true });
  } catch {
    await writeFile(catalogPath, original[0], "utf8").catch(() => {});
    await writeFile(bindingsPath, original[1], "utf8").catch(() => {});
    const writtenProduct = await readJson({ path: productPath, code: "fixture_product_partial" }).catch(() => null);
    if (JSON.stringify(writtenProduct) === JSON.stringify(marker.product)) {
      await rm(productPath, { force: true }).catch(() => {});
    }
    await rm(markerPath, { force: true }).catch(() => {});
    fail({ code: "fixture_write_failed" });
  }
}

async function cleanupFixture({ isolationDir, target, runId }) {
  const markerPath = fixtureMarkerPath({ isolationDir, runId });
  const marker = await readJson({ path: markerPath, code: "fixture_marker_missing" });
  if (marker.schemaVersion !== 1 || marker.runId !== runId || marker.accountId !== process.env.PROMOTION_STRIPE_SANDBOX_EXPECTED_ACCOUNT
    || marker.mode !== "test") {
    fail({ code: "fixture_marker_scope_mismatch" });
  }
  const catalogPath = resolve(target.catalogRoot, "manifest.json");
  const bindingsPath = resolve(target.appRoot, "catalog-bindings/stripe.json");
  const productPath = resolve(target.catalogRoot, marker.productPath);
  const [catalog, bindings, product] = await Promise.all([
    readJson({ path: catalogPath }),
    readJson({ path: bindingsPath }),
    readJson({ path: productPath }),
  ]);
  const releaseIndex = catalog.releases.findIndex((release) => JSON.stringify(release) === JSON.stringify(marker.release));
  const saleIndex = catalog.sales.findIndex((sale) => JSON.stringify(sale) === JSON.stringify(marker.sale));
  const bindingIndex = bindings.findIndex((binding) => JSON.stringify(binding) === JSON.stringify(marker.binding));
  if (releaseIndex < 0 || saleIndex < 0 || bindingIndex < 0 || JSON.stringify(product) !== JSON.stringify(marker.product)) {
    fail({ code: "fixture_changed_since_prepare" });
  }
  const nextCatalog = {
    ...catalog,
    releases: catalog.releases.filter((_, index) => index !== releaseIndex),
    sales: catalog.sales.filter((_, index) => index !== saleIndex),
  };
  const nextBindings = bindings.filter((_, index) => index !== bindingIndex);
  await writeJson({ path: catalogPath, value: nextCatalog });
  await writeJson({ path: bindingsPath, value: nextBindings });
  await rm(productPath);
  await rm(markerPath);
}

function parseOptions({ argv }) {
  const options = {};
  for (let index = 0; index < argv.length; index += 1) {
    const key = argv[index];
    const value = argv[index + 1];
    if (!key?.startsWith("--") || !value || value.startsWith("--")) {
      fail({ code: "invalid_command_arguments" });
    }
    options[key.slice(2)] = value;
    index += 1;
  }
  const known = ["mode", "kind", "isolation-dir", "source-root", "run-id", "price-id", "input-file"];
  if (Object.keys(options).some((key) => !known.includes(key)) || !["prepare", "cleanup"].includes(options.mode)) {
    fail({ code: "invalid_command_arguments" });
  }
  if (options.kind !== "one_time" && options.kind !== "subscription") {
    fail({ code: "product_kind_required" });
  }
  if (!options["run-id"] || !/^[a-z0-9][a-z0-9-]{0,40}$/.test(options["run-id"])) {
    fail({ code: "run_id_invalid" });
  }
  return {
    mode: options.mode,
    kind: options.kind,
    isolationDir: options["isolation-dir"],
    sourceRoot: options["source-root"],
    runId: options["run-id"],
    priceId: options["price-id"],
    inputFile: options["input-file"],
  };
}

async function assertIsolatedRoot({ value }) {
  if (!value) {
    fail({ code: "isolation_directory_required" });
  }
  let isolationDir;
  let sourceRoot;
  try {
    [isolationDir, sourceRoot] = await Promise.all([realpath(value), realpath(SOURCE_ROOT)]);
  } catch {
    fail({ code: "fixture_requires_existing_isolation_directory" });
  }
  const temporaryRoots = await Promise.all([tmpdir(), "/tmp", "/private/tmp"].map((root) => realpath(root).catch(() => resolve(root))));
  const underTemporaryRoot = temporaryRoots.some((parent) => isInside({ parent, child: isolationDir }));
  if (!underTemporaryRoot || isInside({ parent: sourceRoot, child: isolationDir }) || isInside({ parent: isolationDir, child: sourceRoot })) {
    fail({ code: "fixture_requires_fresh_external_tmp_copy" });
  }
  return isolationDir;
}

function isInside({ parent, child }) {
  const relativePath = relative(resolve(parent), resolve(child));
  return relativePath === "" || (!relativePath.startsWith(`..${sep}`) && relativePath !== "..");
}

function fixtureMarkerPath({ isolationDir, runId }) {
  return resolve(isolationDir, `.promotion-stripe-sandbox-fixture-${runId}.json`);
}

async function pathExists({ path }) {
  try {
    await readFile(path);
    return true;
  } catch {
    return false;
  }
}

async function readJson({ path, code = "fixture_source_unreadable" }) {
  try {
    return JSON.parse(await readFile(path, "utf8"));
  } catch {
    fail({ code });
  }
}

async function writeJson({ path, value, exclusive = false }) {
  await writePrivateJson({ path, value, mode: 0o644, exclusive });
}

async function writePrivateJson({ path, value, mode = 0o600, exclusive = false }) {
  const outputPath = resolve(path);
  await mkdir(dirname(outputPath), { recursive: true, mode: 0o700 });
  const content = `${JSON.stringify(value, null, 2)}\n`;
  if (exclusive) {
    let handle;
    let created = false;
    try {
      handle = await open(outputPath, "wx", mode);
      created = true;
      await handle.writeFile(content, "utf8");
      await handle.sync();
      return;
    } catch {
      if (created) {
        await rm(outputPath, { force: true }).catch(() => {});
      }
      fail({ code: "fixture_write_failed" });
    } finally {
      await handle?.close();
    }
  }
  const temporaryPath = `${outputPath}.${process.pid}.tmp`;
  try {
    await writeFile(temporaryPath, content, { encoding: "utf8", mode, flag: "wx" });
    await rename(temporaryPath, outputPath);
  } catch {
    await rm(temporaryPath, { force: true }).catch(() => {});
    fail({ code: "fixture_write_failed" });
  }
}

function sameReference({ first, second }) {
  return first?.id === second.id && first?.revision === second.revision;
}

function requireOptIn() {
  if (process.env.PROMOTION_STRIPE_SANDBOX_OPT_IN !== "1") {
    fail({ code: "sandbox_opt_in_required" });
  }
}

function fail({ code }) {
  throw Object.assign(new Error(code), { code });
}

main().catch((error) => {
  process.stderr.write(`${typeof error?.code === "string" ? error.code : "sandbox_catalog_fixture_failed"}\n`);
  process.exitCode = 1;
});
