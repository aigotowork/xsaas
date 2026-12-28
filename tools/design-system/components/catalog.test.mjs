import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'vitest';
import { buildCatalog } from './catalog.mjs';
import { getReferenceRelocations, relocatePath } from './migration-map.mjs';

const foundation = 'packages/ui/src/components';
const newline = String.fromCharCode(10);
const basic = ['/** @aiusage Trigger an action; callers supply its label and callback. */', 'export function Button(props: { label: string; onPress?: () => void }) { return props.label; }'].join(newline);

function fixture(run) {
  const root = mkdtempSync(join(tmpdir(), 'design-system-catalog-'));
  function put(path, content) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
  put('tsconfig.json', JSON.stringify({ compilerOptions: { strict: true, target: 'ES2024', module: 'ESNext', moduleResolution: 'Bundler', noEmit: true, jsx: 'react-jsx' } }));
  put(foundation + '/.xmeta.yaml', ['schema: package', 'description: Foundation controls.'].join(newline));
  put(foundation + '/actions/.xmeta.yaml', ['schema: package', 'description: Trigger user actions.'].join(newline));
  put(foundation + '/actions/button.tsx', basic);
  try {
    return run({ root, put, build: () => buildCatalog({ root, roots: [foundation] }) });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

test('parent routes to direct children; leaf exposes the actual public export and signature', () => fixture(({ build }) => {
  const outputs = build();
  const parent = outputs.find((entry) => entry.path.endsWith('components/AGENTS.md')).text;
  const leaf = outputs.find((entry) => entry.path.endsWith('actions/AGENTS.md')).text;
  assert.ok(parent.includes('actions/AGENTS.md'));
  assert.ok(!parent.includes('Button') && !parent.includes('onPress'));
  assert.ok(leaf.includes('@xsaas/ui/components/actions/button.tsx'));
  assert.ok(leaf.includes('Button') && leaf.includes('label: string'));
  assert.ok(leaf.includes('Trigger an action'));
}));

test('reexports inherit original usage and a barrel becomes the single public entry', () => fixture(({ put, build }) => {
  put(foundation + '/actions/index.ts', 'export { Button as Action } from "./button";');
  const leaf = build().find((entry) => entry.path.endsWith('actions/AGENTS.md')).text;
  assert.ok(leaf.includes('Action') && leaf.includes('Trigger an action'));
  assert.ok(!leaf.includes('## [button.tsx]'));
  assert.ok(leaf.includes('Import: ' + String.fromCharCode(96) + '@xsaas/ui/components/actions/index.ts' + String.fromCharCode(96)));
}));

test('missing or empty runtime usage fails instead of inferring semantics from names', () => fixture(({ put, build }) => {
  put(foundation + '/actions/button.tsx', 'export function Button() { return 1; }');
  assert.throws(build, /Missing @aiusage/);
  put(foundation + '/actions/button.tsx', ['/** @aiusage */', 'export function Button() { return 1; }'].join(newline));
  assert.throws(build, /Missing @aiusage/);
}));

test('declaration failures are reported together before any guide is rendered', () => fixture(({ put, build }) => {
  put(foundation + '/actions/button.tsx', 'export const First = 1; export const Second = 2;');
  put(foundation + '/actions/other.ts', 'export const Third = 3;');
  assert.throws(build, (error) => ['First', 'Second', 'Third'].every((name) => error.message.includes('#' + name)));
}));

test('missing directory metadata and unresolved reexports fail before guide writes', () => fixture(({ put, build }) => {
  put(foundation + '/new-group/unknown.ts', '/** @aiusage Return an example. */ export const example = 1;');
  assert.throws(build, /Missing directory responsibility/);
  put(foundation + '/new-group/.xmeta.yaml', ['schema: package', 'description: Example group.'].join(newline));
  put(foundation + '/actions/index.ts', 'export { Missing } from "./absent";');
  assert.throws(build, /Unresolved public export/);
}));

test('business dependencies are refused through aliases and relative paths', () => fixture(({ put, build }) => {
  put(foundation + '/actions/button.tsx', 'import "@xsaas/app/generated/actions/save.ts";' + newline + basic);
  assert.throws(build, /Foundation depends on a business or host module/);
  put(foundation + '/actions/button.tsx', 'import "../../../../saas-client/src/components/account";' + newline + basic);
  assert.throws(build, /Foundation depends on a business or host module/);
  put(foundation + '/actions/button.tsx', 'import "@xsaas/saas-server/modules/billing/service.ts";' + newline + basic);
  assert.throws(build, /Foundation depends on a business or host module/);
  put(foundation + '/actions/button.tsx', 'import "@xsaas/app/config/constants.ts";' + newline + basic);
  assert.throws(build, /Foundation depends on a business or host module/);
  put(foundation + '/actions/button.tsx', 'import "@xsaas/app/generated/i18n/resource-loaders.ts";' + newline + basic);
  assert.throws(build, /Foundation depends on a business or host module/);
}));

test('selected payload-free message descriptors remain valid presentation inputs', () => fixture(({ put, build }) => {
  put(foundation + '/actions/button.tsx', 'import "@xsaas/app/generated/i18n/messages.ts";' + newline + basic);
  assert.ok(build()[1].text.includes('Button'));
}));

test('a selected application config supplies compiler options when the root is solution-only', () => fixture(({ root, put }) => {
  put('apps/selected/tsconfig.json', JSON.stringify({ extends: '../../tsconfig.json', compilerOptions: { strict: true, module: 'ESNext', target: 'ES2024' } }));
  put('tsconfig.json', JSON.stringify({ files: [], references: [{ path: './apps/selected' }] }));
  const outputs = buildCatalog({ root, roots: [foundation], configFile: join(root, 'apps/selected/tsconfig.json') });
  assert.ok(outputs[1].text.includes('label: string'));
}));

test('fixture assets are excluded; generation is repeatable and tracks contract edits', () => fixture(({ put, build }) => {
  for (const suffix of ['test', 'spec', 'fixture', 'preview', 'stories']) {
    put(foundation + '/actions/button.' + suffix + '.tsx', 'export const testOnly = 1;');
  }
  const first = build();
  assert.deepEqual(build(), first);
  assert.ok(first.every((entry) => !entry.text.includes('testOnly')));
  put(foundation + '/actions/button.tsx', basic.replace('label: string', 'label: number'));
  assert.notEqual(build()[1].text, first[1].text);
}));

test('metadata guidance and usage text preserve constraints and Markdown table structure', () => fixture(({ put, build }) => {
  put(foundation + '/actions/.xmeta.yaml', ['schema: package', 'description: Action controls.', 'content: |', '  Preserve accessible names.'].join(newline));
  put(foundation + '/actions/button.tsx', ['/** @aiUsage Accept A | B; preserve the existing convention. */', 'export const Button = "one";'].join(newline));
  const leaf = build()[1].text;
  assert.ok(leaf.includes('Preserve accessible names'));
  assert.ok(leaf.includes('A &#124; B'));
}));

test('migration mapping is explicit, longest-prefix aware and idempotent', () => {
  const landing = 'src/design-system/components/button';
  assert.ok(!getReferenceRelocations(['tools/example.test.ts']).some(([from]) => from === landing));
  assert.ok(getReferenceRelocations([landing + '.tsx']).some(([from]) => from === landing));
  const pairs = [
    ['src/components/ui/button.tsx', 'src/design-system/components/actions/button.tsx'],
    ['src/design-system/components/button.tsx', 'src/design-system/components/actions/button.tsx'],
    ['src/components/tiptap-node/image-node/image-node-extension.ts', 'src/lib/cms/rendering/cms-image-extension.ts'],
    ['src/components/tiptap-node/alert-block/alert-block.ts', 'src/design-system/editor/nodes/alert-block/alert-block.ts'],
    ['src/components/ui/button-extra.tsx', 'src/components/ui/button-extra.tsx'],
  ];
  for (const [from, to] of pairs) {
    assert.equal(relocatePath(from), to);
    assert.equal(relocatePath(to), to);
  }
});
