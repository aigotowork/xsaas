import { execFile } from "node:child_process";
import { mkdtemp, readFile, readdir, rm, stat } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, posix, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { gzipSync } from "node:zlib";

const MIB = 1024 * 1024;
const PAID_ASSET_COUNT = 100_000;
// https://developers.cloudflare.com/workers/platform/limits/ and /workers/observability/source-maps/
export const DEPLOYMENT_LIMITS = {
  workerBytes: 64 * MIB,
  sourceMapEncodedBytes: 60 * MIB,
  sourceMapGzipBytes: 15 * MIB,
  assetBytes: 25 * MIB,
  assetCount: { free: 20_000, paid: PAID_ASSET_COUNT, unknown: PAID_ASSET_COUNT },
};
const LARGEST_ITEMS = 10;
const WRANGLER_MAX_BUFFER = 16 * MIB;
const execFileAsync = promisify(execFile);
const wranglerRequire = createRequire(import.meta.resolve("wrangler"));
const viteRequire = createRequire(import.meta.resolve("vite"));

/** Inspect the existing build with the same collector and map normalization used by deploy. */
export async function inspectDeploymentArtifact({ configPath, analysisDirectory = ".bundle-analysis", plan = "unknown" }) {
  if (!Object.hasOwn(DEPLOYMENT_LIMITS.assetCount, plan)) {
    throw new Error("Workers plan must be free, paid or unknown.");
  }
  const config = JSON.parse(await readFile(configPath, "utf8"));
  if (config.no_bundle !== true || config.build?.command || config.containers?.length) {
    throw new Error("Artifact inspection requires generated no_bundle JSON configuration without build commands or containers.");
  }
  const temporaryDirectory = await mkdtemp(join(tmpdir(), "deployment-artifact-"));
  try {
    const uploadPath = join(temporaryDirectory, "worker.multipart");
    await execFileAsync(process.execPath, [
      join(dirname(wranglerRequire.resolve("wrangler/package.json")), "bin/wrangler.js"),
      "deploy", "--dry-run", "--config", resolve(configPath), "--outfile", uploadPath, "--outdir", join(temporaryDirectory, "modules"),
    ], {
      maxBuffer: WRANGLER_MAX_BUFFER,
      env: { ...process.env, WRANGLER_SEND_METRICS: "false", WRANGLER_LOG_PATH: join(temporaryDirectory, "wrangler.log") },
    });
    const serialized = await readFile(uploadPath);
    const boundary = serialized.subarray(2, serialized.indexOf("\r\n")).toString();
    const form = await new Response(serialized, {
      headers: { "Content-Type": `multipart/form-data; boundary=${boundary}` },
    }).formData();
    const metadata = JSON.parse(form.get("metadata"));
    if (typeof metadata.main_module !== "string") {
      throw new Error("Artifact inspection requires a module Worker with main_module metadata.");
    }
    const modules = [];
    const maps = [];
    for (const [name, part] of form) {
      if (typeof part === "string") {
        continue;
      }
      const content = Buffer.from(await part.arrayBuffer());
      (part.type === "application/source-map" ? maps : modules).push({ name, content, type: part.type });
    }
    // Wrangler's bundle reporter orders additional modules before the entry when gzipping.
    const orderedModules = [
      ...modules.filter((module) => module.name !== metadata.main_module),
      ...modules.filter((module) => module.name === metadata.main_module),
    ];
    const assets = await inspectAssets({ config, configPath });
    return {
      plan,
      worker: {
        moduleCount: modules.length,
        uncompressedBytes: orderedModules.reduce((total, module) => total + module.content.length, 0),
        gzipBytes: gzipSync(Buffer.concat(orderedModules.map((module) => module.content))).length,
      },
      sourceMaps: {
        count: maps.length,
        encodedBytes: maps.reduce((total, map) => total + map.content.length, 0),
        gzipBytes: maps.reduce((total, map) => total + gzipSync(map.content).length, 0),
      },
      assets,
      startupClosure: await inspectStartupClosure({ entry: metadata.main_module, modules }),
      largestModules: largest(modules.map((module) => ({ name: module.name, bytes: module.content.length }))),
      largestSourceMaps: largest(maps.map((map) => ({ name: map.name, bytes: map.content.length }))),
      largestSourceGroups: await inspectSourceGroups({ analysisDirectory, configPath, modules }),
    };
  } finally {
    // The native multipart includes configuration/bindings, so retain only the numeric report.
    await rm(temporaryDirectory, { recursive: true, force: true });
  }
}

/** Pure policy seam: exact limits are accepted; no percentage growth budget is imposed. */
export function deploymentArtifactViolations(report) {
  const limits = DEPLOYMENT_LIMITS;
  return [
    { name: "Worker uncompressed bytes", actual: report.worker.uncompressedBytes, limit: limits.workerBytes },
    { name: "Encoded source-map bytes", actual: report.sourceMaps.encodedBytes, limit: limits.sourceMapEncodedBytes },
    { name: "Largest CDN asset bytes", actual: report.assets.largestBytes, limit: limits.assetBytes },
    { name: `${report.plan} plan CDN asset count`, actual: report.assets.count, limit: limits.assetCount[report.plan] },
  ].filter((budget) => budget.actual > budget.limit);
}

export function deploymentArtifactMetrics(report) {
  return {
    workerModuleCount: report.worker.moduleCount,
    sourceMapCount: report.sourceMaps.count,
    sourceMapEncodedBytes: report.sourceMaps.encodedBytes,
    sourceMapGzipBytes: report.sourceMaps.gzipBytes,
    assetCount: report.assets.count,
    assetBytes: report.assets.bytes,
    assetLargestBytes: report.assets.largestBytes,
    startupClosureBytes: report.startupClosure.bytes,
    startupClosureModuleCount: report.startupClosure.moduleCount,
  };
}

async function inspectAssets({ config, configPath }) {
  if (!config.assets?.directory) {
    return { count: 0, bytes: 0, largestBytes: 0, largest: [] };
  }
  const directory = resolve(dirname(configPath), config.assets.directory);
  // Resolve through Wrangler so its installed platform tooling owns the asset ignore contract.
  const { buildAssetManifest } = await import(pathToFileURL(wranglerRequire.resolve("miniflare")).href);
  const { assetsReverseMap } = await buildAssetManifest(directory);
  const assets = [];
  for (const { filePath } of Object.values(assetsReverseMap)) {
    assets.push({ name: filePath, bytes: (await stat(join(directory, filePath))).size });
  }
  return {
    count: assets.length,
    bytes: assets.reduce((total, asset) => total + asset.bytes, 0),
    largestBytes: Math.max(0, ...assets.map((asset) => asset.bytes)),
    largest: largest(assets),
  };
}

async function inspectStartupClosure({ entry, modules }) {
  const { parseAst } = await import(pathToFileURL(viteRequire.resolve("rolldown/parseAst")).href);
  const byName = new Map(modules.map((module) => [module.name, module]));
  const visited = new Set();
  const queue = [entry];
  let bytes = 0;
  while (queue.length > 0) {
    const name = queue.pop();
    if (visited.has(name)) {
      continue;
    }
    const uploadedModule = byName.get(name);
    if (!uploadedModule) {
      throw new Error(`Static import ${name} is absent from the upload.`);
    }
    visited.add(name);
    bytes += uploadedModule.content.length;
    queue.push(...staticModuleDependencies({ uploadedModule, byName, parseAst }));
  }
  return { bytes, moduleCount: visited.size };
}

function staticModuleDependencies({ uploadedModule, byName, parseAst }) {
  if (uploadedModule.type !== "application/javascript+module") {
    return [];
  }
  const dependencies = [];
  const program = parseAst(uploadedModule.content.toString());
  for (const statement of program.body) {
    if (!["ImportDeclaration", "ExportNamedDeclaration", "ExportAllDeclaration"].includes(statement.type) || !statement.source) {
      continue;
    }
    const specifier = statement.source.value;
    if (specifier.startsWith(".")) {
      dependencies.push(posix.normalize(posix.join(posix.dirname(uploadedModule.name), specifier)));
    } else if (byName.has(specifier)) {
      dependencies.push(specifier);
    }
  }
  return dependencies;
}

async function inspectSourceGroups({ analysisDirectory, configPath, modules }) {
  let files;
  try {
    files = await readdir(analysisDirectory);
  } catch (error) {
    if (error.code === "ENOENT") {
      return null;
    }
    throw error;
  }
  const moduleNames = new Set(modules.map((module) => module.name));
  const groups = new Map();
  for (const file of files.filter((file) => file.endsWith(".json"))) {
    const analysis = JSON.parse(await readFile(join(analysisDirectory, file), "utf8"));
    for (const sourceModule of uploadedAnalysisModules({ analysis, configPath, moduleNames })) {
      const group = sourceGroupName(sourceModule.id);
      groups.set(group, (groups.get(group) ?? 0) + sourceModule.renderedLength);
    }
  }
  return largest([...groups].map(([name, bytes]) => ({ name, bytes })));
}

function uploadedAnalysisModules({ analysis, configPath, moduleNames }) {
  if (!analysis.outputDirectory) {
    return [];
  }
  return analysis.chunks.filter((chunk) => {
    const name = relative(dirname(resolve(configPath)), resolve(analysis.outputDirectory, chunk.fileName)).replaceAll("\\", "/");
    return moduleNames.has(name);
  }).flatMap((chunk) => chunk.modules);
}

function sourceGroupName(id) {
  const normalized = id.replaceAll("\\", "/");
  if (!normalized.includes("/node_modules/")) {
    return relative(process.cwd(), normalized).split("/").slice(0, 3).join("/");
  }
  const packagePath = normalized.split("/node_modules/").at(-1);
  return packagePath.split("/").slice(0, packagePath.startsWith("@") ? 2 : 1).join("/");
}

function largest(items) {
  return items.sort((left, right) => right.bytes - left.bytes || left.name.localeCompare(right.name)).slice(0, LARGEST_ITEMS);
}
