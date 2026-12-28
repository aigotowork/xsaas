/** @aiPurpose Expose one build-time MDX generation as lightweight metadata and finite lazy ESM maps. */
import path from "node:path";
import type { Plugin } from "vite";
import { buildFileContent } from "./build.ts";
import type { ContentBuild, ContentBuildOptions } from "./build.ts";

const PREFIX = "virtual:content-";
const BODY_PREFIX = `${PREFIX}body/`;
const TEXT_PREFIX = `${PREFIX}text/`;
const MODULES = new Set([`${PREFIX}manifest`, `${PREFIX}bodies`, `${PREFIX}text`, `${PREFIX}diagnostics`, `${PREFIX}route-capabilities`]);

/** @aiPurpose Integrate configured product roots with Vite/Vinext. @aiUsage Put contentFiles({config, release}) before vinext(); inject config, never import it here. */
export function contentFiles(options: ContentBuildOptions): Plugin {
  let rootDir = options.rootDir;
  let generation: Promise<ContentBuild> | null = null;
  let revision = 0;
  const read = () => generation ??= buildFileContent({ ...options, rootDir, release: revision ? `${options.release}:dev:${revision}` : options.release });

  return {
    // Vinext recognizes this name and skips probing its optional raw-MDX Rollup delegate.
    name: "mdx",
    enforce: "pre",
    configResolved(config) {
      rootDir ??= config.root;
    },
    async buildStart() {
      const result = await read();
      for (const file of [...result.watchedFiles, ...result.roots]) {
        this.addWatchFile(file);
      }
    },
    async configureServer(server) {
      const result = await read();
      server.watcher.add(result.roots);
      server.watcher.on("all", (event, file) => {
        if (!["add", "change", "unlink"].includes(event) || !result.roots.some((root) => file.startsWith(`${root}${path.sep}`))) {
          return;
        }
        generation = null;
        revision++;
        for (const environment of Object.values(server.environments)) {
          for (const contentModule of environment.moduleGraph.idToModuleMap.values()) {
            if (contentModule.id?.startsWith(`\0${PREFIX}`)) {
              environment.moduleGraph.invalidateModule(contentModule);
            }
          }
          environment.hot.send({ type: "full-reload" });
        }
      });
    },
    async resolveId(id, importer) {
      if (MODULES.has(id) || id.startsWith(BODY_PREFIX) || id.startsWith(TEXT_PREFIX)) {
        return `\0${id}`;
      }
      if (importer?.startsWith(`\0${BODY_PREFIX}`) && id.startsWith(".")) {
        const token = decodeURIComponent(importer.slice(`\0${BODY_PREFIX}`.length));
        const body = (await read()).bodies.get(token);
        if (body) {
          return this.resolve(path.resolve(path.dirname(body.file), id), undefined, { skipSelf: true });
        }
      }
      return null;
    },
    async load(id) {
      if (!id.startsWith(`\0${PREFIX}`)) {
        return null;
      }
      if (this.environment.name === "client") {
        throw new Error("content.server-only-module");
      }
      const result = await read();
      const moduleId = id.slice(1);
      if (moduleId === `${PREFIX}manifest`) {
        return `export default ${JSON.stringify(result.manifest)};`;
      }
      if (moduleId === `${PREFIX}diagnostics`) {
        return `export default ${JSON.stringify(result.diagnostics)};`;
      }
      if (moduleId === `${PREFIX}route-capabilities`) {
        return `export default ${JSON.stringify(result.routeCapabilities)};`;
      }
      if (moduleId === `${PREFIX}bodies`) {
        const loaders = [...result.bodies.keys()].map((token) => `${JSON.stringify(token)}:()=>import(${JSON.stringify(`${BODY_PREFIX}${encodeURIComponent(token)}`)})`);
        return `export default {${loaders.join(",")}};`;
      }
      if (moduleId === `${PREFIX}text`) {
        const loaders = Object.keys(result.text).map((locale) => `${JSON.stringify(locale)}:()=>import(${JSON.stringify(`${TEXT_PREFIX}${locale}`)})`);
        return `export default {${loaders.join(",")}};`;
      }
      if (moduleId.startsWith(TEXT_PREFIX)) {
        const locale = moduleId.slice(TEXT_PREFIX.length);
        const shard = Object.entries(result.text).find(([key]) => key === locale)?.[1];
        if (!shard) {
          throw new Error(`content.unknown-text-shard ${locale}`);
        }
        return `export default ${JSON.stringify(shard)};`;
      }
      const token = decodeURIComponent(moduleId.slice(BODY_PREFIX.length));
      const body = result.bodies.get(token);
      if (!body) {
        throw new Error("content.unknown-body-token");
      }
      return body.code;
    },
  };
}
