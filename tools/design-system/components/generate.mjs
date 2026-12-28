import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { resolveApplicationContext } from '@xsaas/tooling/application/context.mjs';
import { fileURLToPath } from 'node:url';
import { buildCatalog } from './catalog.mjs';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const GUIDANCE = '[guidance] Component guides derive from native declarations, meaningful @aiusage and directory responsibilities. Correct the owning metadata/declaration, then regenerate; do not edit generated AGENTS.md or add placeholder usage.\nSee tools/design-system/components/README.md and docs/engineering-governance/component-structure.md.';
const args = process.argv.slice(2);
if (args.includes('--help')) {
  console.log('pnpm design-system:guides [--check]\nGenerate AGENTS.md from directory .xmeta.yaml and exported TypeScript declarations/@aiusage. --check validates without writing.');
  process.exit(0);
}
if (args.some((arg) => arg !== '--check')) {
  throw new Error('Unknown argument; use --help.');
}
const check = args.includes('--check');
// Resolve every public entry first; malformed metadata or missing semantics must not partly update guides.
let outputs;
try {
  const application = resolveApplicationContext({ root });
  outputs = buildCatalog({ root, configFile: join(application.appRoot, "tsconfig.json") });
} catch (error) {
  console.error(GUIDANCE);
  throw error;
}
let changed = 0;
for (const output of outputs) {
  const before = existsSync(output.path) ? readFileSync(output.path, 'utf8') : undefined;
  if (before === output.text) {
    continue;
  }
  changed++;
  if (check) {
    console.error('Stale or missing guide: ' + relative(root, output.path));
  } else {
    writeFileSync(output.path, output.text);
  }
}
console.log(JSON.stringify({ mode: check ? 'check' : 'generate', directories: outputs.length, exports: outputs.reduce((total, item) => total + item.exports, 0), changed }));
if (check && changed) {
  console.error(GUIDANCE);
  process.exitCode = 1;
}
