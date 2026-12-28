/** @aiPurpose Host real component scenes with isolated preview effects and the native browser/accessibility addons. */
import { fileURLToPath } from "node:url";
import { appAliases, resolveApplicationContext, resolveSourceSpecifier } from "../../packages/tooling/src/application/context.mjs";
import tailwindcss from "@tailwindcss/vite";
import remarkGfm from "remark-gfm";
import type { StorybookConfig } from "@storybook/nextjs-vite";
import { createStorybookAliases } from "./aliases.ts";
import { STORYBOOK_SELECTION_ENV, storybookStories } from "./story-selection.mjs";
import { storybookWatchOptions } from "./watch.ts";

const application = resolveApplicationContext();
const { aliases, resolveStorybookEffect } = createStorybookAliases({
  resolveSource({ specifier }) {
    const target = resolveSourceSpecifier({ specifier, context: application });
    if (!target) {
      throw new Error(`Expected a workspace Storybook source: ${specifier}`);
    }
    return target;
  },
});
const storybookAliases = aliases();

const config: StorybookConfig = {
  stories: storybookStories({ selectionJson: process.env[STORYBOOK_SELECTION_ENV], app: application.id }),
  addons: [
    { name: "@storybook/addon-docs", options: { mdxPluginOptions: { mdxCompileOptions: { remarkPlugins: [remarkGfm] } } } },
    "@storybook/addon-a11y",
    "@storybook/addon-vitest",
  ],
  framework: {
    name: "@storybook/nextjs-vite",
    options: { builder: { viteConfigPath: fileURLToPath(new URL("./vite.config.ts", import.meta.url)) } },
  },
  features: { experimentalRSC: true },
  async viteFinal(config) {
    config.server ??= {};
    config.server.watch = storybookWatchOptions({ watch: config.server.watch });
    config.plugins ??= [];
    config.plugins.push(tailwindcss(), {
      name: "storybook-external-effects",
      enforce: "pre",
      resolveId(source, importer) {
        return resolveStorybookEffect({ source, importer });
      },
    });
    config.resolve ??= {};
    const inheritedAliases = config.resolve.alias ?? [];
    config.resolve.alias = [
      ...storybookAliases,
      ...(Array.isArray(inheritedAliases) ? inheritedAliases : Object.entries(inheritedAliases).map(([find, replacement]) => ({ find, replacement }))),
      ...appAliases(application).vite,
    ];
    return config;
  },
};

export default config;
