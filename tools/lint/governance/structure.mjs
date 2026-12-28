import { lstatSync, readFileSync, realpathSync } from "node:fs";
import { dirname, posix, resolve } from "node:path";
import { createProcessor } from "@mdx-js/mdx";
import remarkGfm from "remark-gfm";
import { API } from "typescript/sync";
import * as ts from "typescript/ast";

export const STRUCTURE_RULES = {
  "governance/source-budget": {
    maxNonemptyLines: 600,
    maxUnicodeCodePoints: 30000,
    principle: "Large source files increase the effort needed to locate and review behavior, even when their responsibilities are cohesive.",
    suggestion: "Review the file's responsibilities and change paths; split only along a real boundary, or retain it with a clear rationale.",
  },
  "governance/directory-files": {
    max: 20,
    principle: "A crowded directory makes ownership and sibling responsibilities harder to scan.",
    suggestion: "Group files only when they form a coherent responsibility; keep small public entries easy to find.",
  },
  "governance/directory-fragmentation": {
    minFiles: 5,
    minAverageLines: 40,
    principle: "Many very small implementations can increase navigation cost without clarifying ownership.",
    suggestion: "Check whether related files belong together; preserve short contracts and legitimate composition boundaries.",
  },
  "governance/readme-required": {
    principle: "A maintained directory needs an entry point that explains its responsibility and contents.",
    suggestion: "Add a concise README covering the directory's purpose, collaborators, and direct files.",
  },
  "governance/readme-size": {
    maxLines: 100,
    maxCharacters: 6000,
    principle: "A directory README should route readers rather than carry every implementation detail.",
    suggestion: "Keep responsibility and navigation in the README; move durable detail to its owning design document.",
  },
  "governance/readme-links": {
    principle: "A broken local link prevents the README from serving as reliable navigation.",
    suggestion: "Repair the target or remove the stale reference; keep generated targets tied to their real generator output.",
  },
  "governance/readme-location": {
    principle: "Detailed design belongs to its owner, so sibling files and another module's private docs are poor substitutes.",
    suggestion: "Move durable design to the owning .docs/ or root docs/ and link to that source.",
  },
};
const ROOTS = new Set(["apps", "src", "tools", "scripts", "packages", "tests", "docs", "content", "public", ".github", ".storybook", ".vscode"]);
const EXCLUDED_DIRECTORIES = new Set(["node_modules", "dist", ".build", ".cache", ".wrangler", ".vinext", "coverage", "vendor", "generated", "artifacts", ".inbox", ".sketches", ".controller"]);
const SOURCE_FILE = /\.(?:[cm]?[jt]sx?|css|scss)$/;
const NON_IMPLEMENTATION = /(?:\.(?:test|spec|stories|d)\.[cm]?[jt]sx?$|(?:^|\/)tests?\/)/;
const NAVIGATION_DOCUMENTS = new Set(["README.md", "AGENTS.md", "START-HERE.md"]);
const processor = createProcessor({ format: "md", remarkPlugins: [remarkGfm] });

/** @param {{ files: { path: string, content: string }[], basePaths: string[], strict?: boolean, scope?: ReadonlySet<string> }} options */
export function inspectStructure({ files, basePaths, strict = false, scope }) {
  const current = new Map(files.filter((file) => isMaintainedPath(file.path)).map((file) => [file.path, file]));
  const previous = new Set(basePaths.filter(isMaintainedPath));
  const previousDirectories = directoryMap([...previous]);
  const directories = directoryMap([...current.keys()]);
  const destinations = new Set([...files.map((file) => file.path), ...directoryMap(files.map((file) => file.path)).keys()]);
  if (current.size === 0) {
    throw new Error("No maintained files discovered; refusing an empty structure check.");
  }
  const diagnostics = [];
  const metrics = [];
  const scopedFiles = scope ? new Map([...current].filter(([path]) => scope.has(posix.dirname(path)))) : current;
  diagnostics.push(...inspectSourceBudgets({ current: scopedFiles }));
  let syntaxApi;
  try {
    for (const [directory, paths] of [...directories].sort(([left], [right]) => left.localeCompare(right))) {
      if (scope && !scope.has(directory)) {
        continue;
      }
      const metric = measureDirectory({ directory, paths, current, newDirectory: !previousDirectories.has(directory) });
      const rule = STRUCTURE_RULES["governance/directory-fragmentation"];
      if (metric.implementationFiles >= rule.minFiles && metric.averageLines < rule.minAverageLines) {
        syntaxApi ??= new API();
        metric.fragmentationReview = reviewFragmentation({ paths, current, syntaxApi });
      }
      metrics.push(metric);
      diagnostics.push(...inspectDirectory(metric));
      diagnostics.push(...inspectReadme({ directory, current, previous, newDirectory: metric.newDirectory, strict, destinations }));
    }
  } finally {
    syntaxApi?.close();
  }
  return {
    schemaVersion: 1,
    summary: { directories: metrics.length, files: current.size, errors: diagnostics.filter((item) => item.severity === "error").length, warnings: diagnostics.filter((item) => item.severity === "warning").length },
    directories: metrics,
    diagnostics,
  };
}

/** @param {{ root: string, paths: Iterable<string>, scope?: ReadonlySet<string> }} options */
export function readStructureFiles({ root, paths, scope }) {
  const files = [];
  const resolvedRoot = realpathSync(root);
  const directories = new Map();
  for (const path of new Set(paths)) {
    const file = readStructureFile({ root: resolvedRoot, path, directories, scope });
    if (file) {
      files.push(file);
    }
  }
  return files;
}

/** A file change can affect its containing directory and every parent inventory. */
export function affectedDirectories(paths) {
  const scope = new Set();
  for (const path of paths) {
    if (!isMaintainedPath(path)) {
      continue;
    }
    let directory = posix.dirname(path);
    scope.add(directory);
    while (directory !== ".") {
      directory = posix.dirname(directory);
      scope.add(directory);
    }
  }
  return scope;
}

/** @returns {{ path: string, files: number, implementationFiles: number, averageLines: number | null, hasReadme: boolean, newDirectory: boolean, fragmentationReview?: ReturnType<typeof reviewFragmentation> }} */
function measureDirectory({ directory, paths, current, newDirectory }) {
  const implementations = paths.filter((path) => SOURCE_FILE.test(path) && !NON_IMPLEMENTATION.test(path));
  const averageLines = implementations.length === 0 ? null : implementations.reduce((sum, path) => sum + nonemptyLines(current.get(path).content), 0) / implementations.length;
  return { path: directory, files: paths.filter((path) => posix.basename(path) !== "README.md").length, implementationFiles: implementations.length, averageLines, hasReadme: current.has(posix.join(directory, "README.md")), newDirectory };
}

function reviewFragmentation({ paths, current, syntaxApi }) {
  const implementations = paths.filter((path) => SOURCE_FILE.test(path) && !NON_IMPLEMENTATION.test(path));
  const excludedFiles = [];
  const retained = [];
  for (const path of implementations) {
    const content = current.get(path).content;
    const classification = /\.[cm]?[jt]sx?$/.test(path) ? classifySource({ path, content, syntaxApi }) : null;
    if (classification) {
      excludedFiles.push({ path, classification });
    } else {
      retained.push(content);
    }
  }
  return { files: retained.length, averageLines: retained.length === 0 ? null : retained.reduce((sum, content) => sum + nonemptyLines(content), 0) / retained.length, excludedFiles };
}

function classifySource({ path, content, syntaxApi }) {
  const lease = syntaxApi.createSourceFile(path, content);
  try {
    if (lease.sourceFile.flags & (ts.NodeFlags.ThisNodeHasError | ts.NodeFlags.ThisNodeOrAnySubNodesHasError)) {
      throw new Error(`Cannot classify malformed source: ${path}`);
    }
    const statements = [...lease.sourceFile.statements];
    const declarations = statements.filter((node) => !isTypeOnlyImport(node));
    if (declarations.length > 0 && declarations.every((node) => ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node) || (ts.isExportDeclaration(node) && node.isTypeOnly))) {
      return "type-only";
    }
    if (statements.length > 0 && statements.every((node) => ts.isExportDeclaration(node) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier))) {
      return "re-export";
    }
    if (declarations.length === 1 && isFrameworkDelegate(declarations[0]) && statements.some((node) => isTypeOnlyImport(node) && node.moduleSpecifier.text === "next")) {
      return "framework-delegate";
    }
    if (isStaticSvgModule(statements)) {
      return "static-svg";
    }
    return null;
  } finally {
    lease.dispose();
  }
}

function isTypeOnlyImport(node) {
  return ts.isImportDeclaration(node) && node.importClause?.isTypeOnly === true;
}

function isFrameworkDelegate(node) {
  if (!ts.isFunctionDeclaration(node) || !node.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.DefaultKeyword) || node.parameters.length !== 0 || node.body?.statements.length !== 1 || !/^Promise<MetadataRoute\./.test(node.type?.getText() ?? "")) {
    return false;
  }
  const returned = node.body.statements[0];
  const call = ts.isReturnStatement(returned) ? returned.expression : null;
  if (!call || !ts.isCallExpression(call) || call.arguments.length !== 0 || !ts.isPropertyAccessExpression(call.expression)) {
    return false;
  }
  const receiver = call.expression.expression;
  const awaited = ts.isParenthesizedExpression(receiver) ? receiver.expression : receiver;
  const imported = ts.isAwaitExpression(awaited) ? awaited.expression : null;
  return !!imported && ts.isCallExpression(imported) && imported.expression.kind === ts.SyntaxKind.ImportKeyword && imported.arguments.length === 1 && ts.isStringLiteral(imported.arguments[0]);
}

function isStaticSvgModule(statements) {
  const runtime = statements.filter((node) => !ts.isImportDeclaration(node) && !ts.isTypeAliasDeclaration(node) && !ts.isInterfaceDeclaration(node));
  const importsMemo = statements.some(isReactMemoImport);
  if (!importsMemo || statements.some((node) => ts.isImportDeclaration(node) && node.moduleSpecifier.text !== "react") || runtime.length < 1 || runtime.length > 2 || !ts.isVariableStatement(runtime[0])) {
    return false;
  }
  const statement = runtime[0];
  if (!statement.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword) || statement.declarationList.declarations.length !== 1) {
    return false;
  }
  const declaration = statement.declarationList.declarations[0];
  const initializer = declaration.initializer;
  if (!ts.isIdentifier(declaration.name) || !isMemoSvgInitializer(initializer)) {
    return false;
  }
  if (runtime.length === 1) {
    return true;
  }
  return isSvgDisplayName({ statement: runtime[1], name: declaration.name.text });
}

function isReactMemoImport(node) {
  return ts.isImportDeclaration(node) && node.moduleSpecifier.text === "react" && node.importClause?.namedBindings
    && !node.importClause.isTypeOnly && ts.isNamedImports(node.importClause.namedBindings)
    && node.importClause.namedBindings.elements.some((element) => !element.isTypeOnly && element.name.text === "memo" && (!element.propertyName || element.propertyName.text === "memo"));
}

function isMemoSvgInitializer(initializer) {
  return !!initializer && ts.isCallExpression(initializer) && ts.isIdentifier(initializer.expression)
    && initializer.expression.text === "memo" && initializer.arguments.length === 1
    && ts.isArrowFunction(initializer.arguments[0]) && isStaticSvgComponent(initializer.arguments[0]);
}

function isSvgDisplayName({ statement, name }) {
  const displayName = ts.isExpressionStatement(statement) ? statement.expression : null;
  return !!displayName && ts.isBinaryExpression(displayName) && displayName.operatorToken.kind === ts.SyntaxKind.EqualsToken
    && displayName.left.getText() === `${name}.displayName` && ts.isStringLiteral(displayName.right) && displayName.right.text === name;
}

function isStaticSvgComponent(arrow) {
  if (arrow.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.AsyncKeyword) || arrow.parameters.length !== 1 || arrow.parameters[0].initializer || !ts.isObjectBindingPattern(arrow.parameters[0].name) || !arrow.parameters[0].name.elements.every((element) => !element.initializer && !element.propertyName && ts.isIdentifier(element.name) && ((element.name.text === "className" && !element.dotDotDotToken) || (element.name.text === "props" && !!element.dotDotDotToken)))) {
    return false;
  }
  const body = ts.isBlock(arrow.body) && arrow.body.statements.length === 1 && ts.isReturnStatement(arrow.body.statements[0]) ? arrow.body.statements[0].expression : arrow.body;
  const svg = body && ts.isParenthesizedExpression(body) ? body.expression : body;
  return !!svg && ts.isJsxElement(svg) && svg.openingElement.tagName.getText() === "svg" && isStaticSvgTree({ node: svg, root: true });
}

function isStaticSvgTree({ node, root = false }) {
  if (ts.isJsxText(node)) {
    return node.text.trim() === "";
  }
  if (!ts.isJsxElement(node) && !ts.isJsxSelfClosingElement(node)) {
    return false;
  }
  const opening = ts.isJsxElement(node) ? node.openingElement : node;
  if (!/^(?:svg|g|path|line|polyline|polygon|circle|ellipse|rect)$/.test(opening.tagName.getText())) {
    return false;
  }
  if (!opening.attributes.properties.every((attribute) => ts.isJsxAttribute(attribute) ? !attribute.initializer || ts.isStringLiteral(attribute.initializer) || (root && attribute.name.getText() === "className" && attribute.initializer.getText() === "{className}") : root && attribute.expression.getText() === "props")) {
    return false;
  }
  return !ts.isJsxElement(node) || node.children.every((child) => isStaticSvgTree({ node: child }));
}

function inspectDirectory(metric) {
  const diagnostics = [];
  if (metric.files > STRUCTURE_RULES["governance/directory-files"].max) {
    diagnostics.push(createDiagnostic({ rule: "governance/directory-files", path: metric.path, severity: "warning", message: `${metric.files} direct files exceed ${STRUCTURE_RULES["governance/directory-files"].max}.` }));
  }
  const fragmentation = STRUCTURE_RULES["governance/directory-fragmentation"];
  const candidate = metric.fragmentationReview ?? { files: metric.implementationFiles, averageLines: metric.averageLines };
  if (candidate.files >= fragmentation.minFiles && candidate.averageLines < fragmentation.minAverageLines) {
    diagnostics.push(createDiagnostic({ rule: "governance/directory-fragmentation", path: metric.path, severity: "warning", message: `${candidate.files} implementation files average ${candidate.averageLines.toFixed(1)} nonempty lines, below ${fragmentation.minAverageLines}; ${candidate.excludedFiles?.length ?? 0} declaration, forwarding, or static resource files excluded after source review.` }));
  }
  return diagnostics;
}

function inspectSourceBudgets({ current }) {
  const diagnostics = [];
  const budget = STRUCTURE_RULES["governance/source-budget"];
  for (const [path, file] of current) {
    if (!SOURCE_FILE.test(path) || /\.d\.[cm]?[jt]sx?$/.test(path)) {
      continue;
    }
    const lines = nonemptyLines(file.content);
    const characters = [...file.content].length;
    const exceeded = [];
    if (lines > budget.maxNonemptyLines) {
      exceeded.push(`${lines} nonempty lines (limit ${budget.maxNonemptyLines})`);
    }
    if (characters > budget.maxUnicodeCodePoints) {
      exceeded.push(`${characters} Unicode code points (limit ${budget.maxUnicodeCodePoints})`);
    }
    if (exceeded.length > 0) {
      diagnostics.push(createDiagnostic({ rule: "governance/source-budget", path, severity: "warning", message: `Source exceeds budget: ${exceeded.join(" and ")}.` }));
    }
  }
  return diagnostics;
}

function createDiagnostic({ rule, path, severity, message, line }) {
  const policy = STRUCTURE_RULES[rule];
  return {
    rule,
    path,
    ...(line === undefined ? {} : { line }),
    severity,
    message,
    principle: policy.principle,
    suggestion: policy.suggestion,
    documentation: `docs/engineering-governance/structure.md#${rule.replace("/", "")}`,
  };
}

function inspectReadme({ directory, current, previous, newDirectory, strict, destinations }) {
  const readme = posix.join(directory, "README.md");
  const content = current.get(readme)?.content;
  if (!content?.trim()) {
    return [createDiagnostic({ rule: "governance/readme-required", path: readme, severity: strict || newDirectory || previous.has(readme) ? "error" : "warning", message: "README is missing or empty." })];
  }
  const diagnostics = [];
  const severity = strict || !previous.has(readme) ? "error" : "warning";
  const size = STRUCTURE_RULES["governance/readme-size"];
  const lines = nonemptyLines(content);
  const characters = [...content].length;
  if (!isGeneratedPackageReadme(readme) && (lines > size.maxLines || characters > size.maxCharacters)) {
    diagnostics.push(createDiagnostic({ rule: "governance/readme-size", path: readme, severity, message: `${lines} nonempty lines / ${characters} Unicode code points; limits are ${size.maxLines} / ${size.maxCharacters}.` }));
  }
  try {
    inspectLinks({ node: processor.parse(content), readme, destinations, severity, diagnostics });
  } catch (error) {
    diagnostics.push(createDiagnostic({ rule: "governance/readme-links", path: readme, severity, message: `Cannot inspect Markdown: ${error.message}` }));
  }
  return diagnostics;
}

function readStructureFile({ root, path, directories, scope }) {
  const absolute = resolve(root, path);
  try {
    const directory = dirname(absolute);
    if (!directories.has(directory)) {
      directories.set(directory, realpathSync(directory) === directory);
    }
    if (!directories.get(directory) || !lstatSync(absolute).isFile()) {
      return null;
    }
    const readContent = (!scope || scope.has(posix.dirname(path))) && isMaintainedPath(path) && (SOURCE_FILE.test(path) || posix.basename(path) === "README.md");
    return { path, content: readContent ? readFileSync(absolute, "utf8") : "" };
  } catch (error) {
    if (error.code !== "ENOENT" && error.code !== "ENOTDIR") {
      throw error;
    }
    return null;
  }
}

function isMaintainedPath(path) {
  const parts = path.split("/");
  return (parts.length === 1 || ROOTS.has(parts[0])) &&
    !parts.some((part) => EXCLUDED_DIRECTORIES.has(part)) &&
    !path.startsWith("build/") &&
    !path.startsWith("tools/lint/anti-slop/") &&
    !/^tools\/design-system-workbench\/(?:tasks|verification)\//.test(path) &&
    !/^(?:packages|apps\/[^/]+\/clients)\/(?:admin-)?(?:sdk|cli)\/src\//.test(path) &&
    !/^(?:src|apps\/[^/]+)\/db\/migrations\/(?:\d+_[^/]+|meta)\//.test(path) &&
    !/(?:^|\/)generated-[^/]+$|\.generated\./.test(path) &&
    !/(?:^|\/)(?:pnpm-lock\.yaml|worker-configuration\.d\.ts)$/.test(path) &&
    !/\.(?:log|tsbuildinfo)$/.test(path) && !parts.some((part) => part === "." || part === "..");
}

function directoryMap(paths) {
  const directories = new Map();
  for (const path of paths) {
    let directory = posix.dirname(path);
    if (!directories.has(directory)) {
      directories.set(directory, []);
    }
    directories.get(directory).push(path);
    while (directory !== ".") {
      directory = posix.dirname(directory);
      if (!directories.has(directory)) {
        directories.set(directory, []);
      }
    }
  }
  return directories;
}

function nonemptyLines(content) {
  return content.split(/\r\n|[\n\r\u2028\u2029]/).filter((line) => line.trim()).length;
}

function inspectLinks({ node, readme, destinations, severity, diagnostics }) {
  if (node.type === "link" || node.type === "definition") {
    const diagnostic = inspectLocalLink({ url: node.url, readme, destinations, severity, line: node.position?.start.line ?? 1 });
    if (diagnostic) {
      diagnostics.push(diagnostic);
    }
  }
  for (const child of node.children ?? []) {
    inspectLinks({ node: child, readme, destinations, severity, diagnostics });
  }
}

function inspectLocalLink({ url, readme, destinations, severity, line }) {
  if (/^(?:[a-z][a-z\d+.-]*:|\/|#)/i.test(url)) {
    return null;
  }
  const target = posix.normalize(posix.join(posix.dirname(readme), decodeURIComponent(url.split(/[?#]/)[0]))).replace(/\/$/, "");
  if (!destinations.has(target)) {
    return createDiagnostic({ rule: "governance/readme-links", path: readme, line, severity, message: `Local link has no destination in the working tree: ${url}` });
  }
  if (!/\.mdx?$/i.test(target) || NAVIGATION_DOCUMENTS.has(posix.basename(target)) || /^(?:apps\/[^/]+\/)?content\//.test(target) || isExcludedProcessRecord(target) || /^packages\/(?:generation|tooling\/src\/codegen\/api-clients)\/[^/]+-readme\.md$/.test(target)) {
    return null;
  }
  if (/^(?:packages|apps\/[^/]+\/clients)\/(?:admin-)?cli\/COMMANDS\.md$/.test(target)) {
    return null;
  }
  const owner = posix.dirname(readme);
  const parts = owner.split("/");
  const internalDocs = parts.includes(".docs") ? parts.slice(0, parts.indexOf(".docs") + 1).join("/") : posix.join(owner, ".docs");
  if (target.startsWith("docs/") || target.startsWith(internalDocs + "/")) {
    return null;
  }
  return createDiagnostic({ rule: "governance/readme-location", path: readme, line, severity, message: `Detailed documentation does not belong to this README's .docs/ or root docs/: ${url}` });
}

function isGeneratedPackageReadme(path) {
  return /^(?:packages|apps\/[^/]+\/clients)\/(?:admin-)?(?:sdk|cli)\/README\.md$/.test(path);
}

function isExcludedProcessRecord(path) {
  return path.startsWith(".controller/") || /^tools\/design-system-workbench\/tasks\/.+\.mdx?$/.test(path);
}
