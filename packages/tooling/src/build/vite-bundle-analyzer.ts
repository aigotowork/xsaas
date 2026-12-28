import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { brotliCompressSync, gzipSync } from "node:zlib";
import type { Plugin, Rolldown } from "vite";
import { resolveApplicationContext } from "../application/context.mjs";

export function analyzeBundle(): Plugin {
  let count = 0;
  const outputDir = join(resolveApplicationContext().outputRoot, "bundle-analysis");

  return {
    name: "local-bundle-analyzer",
    apply: "build" as const,
    configResolved() {
      rmSync(outputDir, { recursive: true, force: true });
      mkdirSync(outputDir, { recursive: true });
    },
    generateBundle(options, bundle) {
      count += 1;
      const pluginContext = this as { environment?: { name?: string } };
      const environmentName =
        pluginContext.environment?.name ?? options.dir?.split("/").at(-1) ?? "build";

      const chunks = Object.values(bundle)
        .filter((item) => item.type === "chunk")
        .map(measureChunk)
        .sort((left, right) => right.size - left.size);

      const assets = Object.values(bundle)
        .filter((item) => item.type === "asset")
        .map(measureAsset)
        .sort((left, right) => right.size - left.size);

      writeFileSync(
        join(outputDir, `${String(count).padStart(2, "0")}-${environmentName}.json`),
        JSON.stringify({ environmentName, outputDirectory: relative(process.cwd(), resolve(options.dir ?? ".")), chunks, assets }, null, 2),
      );
    },
  };
}

function measureChunk(chunk: Rolldown.OutputChunk) {
  const code = chunk.code ?? "";
  const modules = Object.entries(chunk.modules ?? {})
    .map(([id, sourceModule]) => measureSourceModule({ id, sourceModule }))
    .sort((left, right) => right.renderedLength - left.renderedLength);

  return {
    fileName: chunk.fileName,
    isEntry: chunk.isEntry,
    isDynamicEntry: chunk.isDynamicEntry,
    ...measureBytes(code),
    imports: chunk.imports,
    dynamicImports: chunk.dynamicImports,
    modules,
  };
}

function measureSourceModule({ id, sourceModule }: { id: string; sourceModule: Rolldown.RenderedModule }) {
  const bundleModule = sourceModule as {
    renderedLength?: number;
    originalLength?: number;
  };
  return {
    id,
    renderedLength: bundleModule.renderedLength ?? 0,
    originalLength: bundleModule.originalLength ?? 0,
  };
}

function measureAsset(asset: Rolldown.OutputAsset) {
  const source = typeof asset.source === "string" ? asset.source : Buffer.from(asset.source);
  return { fileName: asset.fileName, ...measureBytes(source) };
}

function measureBytes(source: string | Buffer) {
  return {
    size: Buffer.byteLength(source),
    gzipSize: gzipSync(source).byteLength,
    brotliSize: brotliCompressSync(source).byteLength,
  };
}
