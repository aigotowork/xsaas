import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, sep } from "node:path";
import { test } from "node:test";
import { normalizeStories } from "storybook/internal/common";
import { getStoriesPathsFromConfig, StoryIndexGenerator } from "storybook/internal/core-server";
import { createRequire } from "node:module";
import { storybookStories, validateStoryFiles } from "./story-selection.mjs";

const { glob } = createRequire(import.meta.resolve("vite"))("tinyglobby");
const { csfIndexer } = await import(new URL("./presets/common-preset.js", import.meta.resolve("storybook/internal/core-server")).href);

await test("default discovery remains the full MDX and TS/TSX source patterns", () => {
  assert.deepEqual(storybookStories({ app: "fixture" }), ["../../packages/*/src/**/*.mdx", "../../packages/*/src/**/*.stories.@(ts|tsx)", "../../apps/fixture/{host,client,admin}/src/**/*.mdx", "../../apps/fixture/{host,client,admin}/src/**/*.stories.@(ts|tsx)"]);
});

await test("native indexing and Vitest glob discovery select only two literal files beside malformed CSF", async () => {
  const fixture = createFixture();
  try {
    const files = ["apps/fixture/host/src/app/[locale]/(app)/one.stories.tsx", "packages/ui/src/components/two.stories.ts"];
    assert.deepEqual(validateStoryFiles({ files, root: fixture.root }), files);
    assert.deepEqual(validateStoryFiles({ files: [files[0]], root: fixture.root }), [files[0]]);
    const stories = storybookStories({ selectionJson: JSON.stringify(files), root: fixture.root });
    const configDir = join(fixture.root, "tools/storybook");
    const paths = await getStoriesPathsFromConfig({ stories, configDir, workingDir: fixture.root });
    assert.deepEqual(relativePaths({ root: fixture.root, paths }), files.toSorted());
    const vitePaths = await glob(stories.map((pattern) => join("tools/storybook", pattern)), { cwd: fixture.root });
    assert.deepEqual(vitePaths.toSorted(), files.toSorted());
    const selected = createIndex({ stories, root: fixture.root });
    await selected.initialize();
    assert.equal(Object.values((await selected.getIndex()).entries).filter((entry) => entry.type === "story").length, 2);

    const broad = storybookStories({ app: "fixture" });
    const broadPaths = await getStoriesPathsFromConfig({ stories: broad, configDir, workingDir: fixture.root });
    assert.ok(relativePaths({ root: fixture.root, paths: broadPaths }).includes(fixture.malformed));
    const full = createIndex({ stories: broad, root: fixture.root });
    await full.initialize();
    await assert.rejects(full.getIndex(), /Unable to index|Unexpected token/);
  } finally {
    rmSync(fixture.root, { recursive: true, force: true });
  }
});

await test("explicit JSON and literal file validation reject missing, duplicate, glob and nonstory inputs", () => {
  const fixture = createFixture();
  try {
    for (const selectionJson of ["", "{", "null", "{}", "[]", '[null]', '["src/missing.stories.tsx"]']) {
      assert.throws(() => storybookStories({ selectionJson, root: fixture.root }));
    }
    const file = "packages/ui/src/components/two.stories.ts";
    for (const files of [[file, file], ["src/**/*.stories.tsx"], ["src/components"], ["src/plain.tsx"], ["../outside.stories.tsx"], ["src/../outside.stories.tsx"], [join(fixture.root, file)], ["src\\components\\two.stories.ts"], ["src//components/two.stories.ts"], ["packages/ui/src/directory.stories.tsx"]]) {
      assert.throws(() => validateStoryFiles({ files, root: fixture.root }));
    }
  } finally {
    rmSync(fixture.root, { recursive: true, force: true });
  }
});

await test("symlink aliases cannot escape src or duplicate a selected real story", () => {
  const fixture = createFixture();
  try {
    writeFileSync(join(fixture.root, "outside.stories.tsx"), "export default {};");
    symlinkSync(join(fixture.root, "outside.stories.tsx"), join(fixture.root, "packages/ui/src/escape.stories.tsx"));
    symlinkSync(join(fixture.root, "packages/ui/src/components/two.stories.ts"), join(fixture.root, "packages/ui/src/alias.stories.ts"));
    assert.throws(() => validateStoryFiles({ files: ["packages/ui/src/escape.stories.tsx"], root: fixture.root }), /outside workspace source/);
    assert.throws(() => validateStoryFiles({ files: ["packages/ui/src/components/two.stories.ts", "packages/ui/src/alias.stories.ts"], root: fixture.root }), /Duplicate/);
  } finally {
    rmSync(fixture.root, { recursive: true, force: true });
  }
});

function createFixture() {
  const root = mkdtempSync(join(tmpdir(), "xsaas-story-selection-"));
  const malformed = "apps/fixture/host/src/app/l/app/one.stories.tsx";
  for (const [filename, source] of [
    ["apps/fixture/host/src/app/[locale]/(app)/one.stories.tsx", 'export default { title: "Selected/Route" }; export const One = { render: () => null };'],
    ["packages/ui/src/components/two.stories.ts", 'export default { title: "Selected/Other" }; export const Two = { render: () => null };'],
    [malformed, "export default {"],
    ["src/plain.tsx", "export const plain = true;"],
  ]) {
    mkdirSync(dirname(join(root, filename)), { recursive: true });
    writeFileSync(join(root, filename), source);
  }
  mkdirSync(join(root, "tools/storybook"), { recursive: true });
  mkdirSync(join(root, "packages/ui/src/directory.stories.tsx"));
  return { root, malformed };
}

function createIndex({ stories, root }) {
  const configDir = join(root, "tools/storybook");
  return new StoryIndexGenerator(normalizeStories(stories, { configDir, workingDir: root }), {
    configDir, workingDir: root, indexers: [csfIndexer], docs: {},
  });
}

function relativePaths({ root, paths }) {
  return paths.map((path) => relative(root, path).split(sep).join("/")).toSorted();
}
