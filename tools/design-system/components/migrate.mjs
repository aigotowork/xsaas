import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmdirSync, writeFileSync } from 'node:fs';
import { dirname, extname, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getReferenceRelocations, relocatePath } from './migration-map.mjs';

const projectRoot = fileURLToPath(new URL('../../../', import.meta.url));
const apply = process.argv.includes('--apply');
const check = process.argv.includes('--check');
const allowed = new Set(['--apply', '--check', '--help']);
if (process.argv.slice(2).some((arg) => !allowed.has(arg)) || (apply && check)) {
  throw new Error('Use --apply or --check, or omit both for a dry run.');
}
if (process.argv.includes('--help')) {
  console.log('node tools/design-system/components/migrate.mjs [--apply | --check]\nDefault: preview moves/reference edits. --apply: execute after preflight. --check: fail if work remains.');
  process.exit(0);
}
process.chdir(projectRoot);
const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z'], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 }).split('\0').filter((file) => file && existsSync(file));
const fileSet = new Set(files);
const moved = files.map((from) => ({ from, to: relocatePath(from) })).filter(({ from, to }) => from !== to);
const destinations = new Set();
for (const { from, to } of moved) {
  if (destinations.has(to) || existsSync(to)) {
    throw new Error(`Refusing to overwrite migration target: ${from} -> ${to}`);
  }
  destinations.add(to);
}
const textExtensions = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.mts', '.cjs', '.css', '.scss', '.json', '.jsonc', '.yaml', '.yml', '.md', '.mdx', '.html']);
const replacements = getReferenceRelocations(files).flatMap(([from, to]) => [[from, to], [from.replace(/^src\//, '@/'), to.replace(/^src\//, '@/')]]).sort((a, b) => b[0].length - a[0].length);
const escaped = replacements.map(([from]) => from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
const pathPattern = new RegExp(`(?:${escaped.join('|')})(?=$|[\\s\\x22\\x27\\x60/.*})\\],;:<>])`, 'g');
const pathMap = new Map(replacements);
const changes = [];
let cmsUpload;
for (const file of files) {
  // Preserve receipts, embedded historical reports and the relocation plan itself.
  if (!textExtensions.has(extname(file)) || file.startsWith('.controller/') || file.startsWith('tools/design-system/components/') || file.includes('/verification/') || file.includes('/artifacts/') || file.startsWith('.agent-guides/') || file.startsWith('.codex/') || file.startsWith('.agents/')) {
    continue;
  }
  const before = readFileSync(file, 'utf8');
  let after = before.replace(pathPattern, (match) => pathMap.get(match));
  if (file === 'src/lib/tiptap-utils.ts') {
    const start = after.indexOf('export const handleImageUpload = async (');
    const end = after.indexOf('\n}\n', start) + 3;
    if (start < 0 || end < start) {
      throw new Error('Cannot isolate the existing CMS uploader; inspect its declaration before migrating.');
    }
    cmsUpload = 'import { uploadImageAction } from "@/actions/upload-image.action"\nimport { CMS_IMAGE_MAX_FILE_SIZE } from "@xsaas/app/config/constants.ts"\n\n' + after.slice(start, end);
    after = after.slice(0, start) + after.slice(end);
    after = after.replace('import { uploadImageAction } from "@/actions/upload-image.action"\n', '').replace('import { CMS_IMAGE_MAX_FILE_SIZE } from "@xsaas/app/config/constants.ts"\n', '');
  }
  after = after.replace('import { handleImageUpload } from "@xsaas/ui/editor/utilities/editor-utils.ts"', 'import { handleImageUpload } from "@xsaas/app/host/src/app/[locale]/(app)/(admin)/admin/cms/_components/editor/image-upload.ts"');
  const targetFile = relocatePath(file);
  // Only rewrite an existing relative path when the importer or target moves.
  after = after.replace(/(["'`])(\.\.?\/[^"'`\n]+)\1/g, (match, quote, specifier) => {
    const resolved = posix.normalize(posix.join(posix.dirname(file), specifier));
    const target = ['', '.ts', '.tsx', '.js', '.mjs', '.scss', '.css', '/index.ts', '/index.tsx'].map((suffix) => resolved + suffix).find((candidate) => fileSet.has(candidate));
    if (!target || (targetFile === file && relocatePath(target) === target)) {
      return match;
    }
    const suffix = target.slice(resolved.length);
    const relocated = relocatePath(target);
    const logicalTarget = suffix && relocated.endsWith(suffix) ? relocated.slice(0, -suffix.length) : relocated;
    const relative = posix.relative(posix.dirname(targetFile), logicalTarget);
    return quote + (relative.startsWith('.') ? relative : `./${relative}`) + quote;
  });
  if (file === 'components.json') {
    const config = JSON.parse(after);
    config.aliases.ui = '@xsaas/ui/components';
    after = JSON.stringify(config, null, 2) + '\n';
  }
  if (file === '.fallowrc.jsonc') {
    after = after.replace('src/components/ui/**', 'src/design-system/components/**');
  }
  if (after !== before) {
    changes.push({ file, targetFile, before, after });
  }
}
// Recheck all inputs before the first write so a stale plan cannot silently replace peer edits.
if (apply) {
  if (cmsUpload && existsSync('src/app/[locale]/(app)/(admin)/admin/cms/_components/editor/image-upload.ts')) {
    throw new Error('Refusing to overwrite the CMS upload adapter.');
  }
  for (const item of changes) {
    if (readFileSync(item.file, 'utf8') !== item.before) {
      throw new Error(`Changed during preflight: ${item.file}`);
    }
  }
  for (const { from, to } of moved) {
    mkdirSync(dirname(to), { recursive: true });
    renameSync(from, to);
  }
  for (const { targetFile, after } of changes) {
    writeFileSync(targetFile, after);
  }
  if (cmsUpload) {
    writeFileSync('src/app/[locale]/(app)/(admin)/admin/cms/_components/editor/image-upload.ts', cmsUpload);
  }
  const emptyCandidates = new Set(moved.flatMap(({ from }) => {
    const parents = [];
    for (let folder = dirname(from); folder !== 'src' && folder !== '.'; folder = dirname(folder)) {
      parents.push(folder);
    }
    return parents;
  }));
  for (const folder of [...emptyCandidates].sort((a, b) => b.length - a.length)) {
    if (existsSync(folder) && readdirSync(folder).length === 0) {
      rmdirSync(folder);
    }
  }
}
console.log(JSON.stringify({ mode: apply ? 'apply' : check ? 'check' : 'dry-run', moves: moved.length, referenceFiles: changes.length, destinations: moved.map(({ from, to }) => `${from} -> ${to}`), references: changes.map(({ targetFile }) => targetFile) }, null, 2));
if (check && (moved.length > 0 || changes.length > 0)) {
  process.exitCode = 1;
}
