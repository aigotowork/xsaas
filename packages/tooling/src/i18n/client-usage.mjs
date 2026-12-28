import { resolveApplicationContext, resolveSourceSpecifier } from "../application/context.mjs";
/** Scan explicit client translation bindings through local imports for provider supply checks. */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import * as ts from "typescript/ast";
import { API } from "typescript/sync";

const REPOSITORY_ROOT = resolveApplicationContext().appRoot;
const SOURCE_FILE = /\.[cm]?[jt]sx?$/;
const CONTENT_BY_FILE = new Map();
const FACTS_BY_ROOT = new Map();
const DESCRIPTORS_BY_ROOT = new Map();

export function sourceFiles(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      return sourceFiles(file);
    }
    return /\.(tsx?|jsx?)$/.test(entry.name) && !/\.(test|spec|d)\.(tsx?|jsx?)$/.test(entry.name) ? [file] : [];
  });
}

/** Inspect source imports and descriptor arguments, without evaluating any application module. */
export function clientUsage({ entries, root = REPOSITORY_ROOT, followImports = true, boundaryPaths = [] }) {
  if (!DESCRIPTORS_BY_ROOT.has(root)) {
    const generated = readSource(path.join(root, "generated/i18n/messages.ts"));
    DESCRIPTORS_BY_ROOT.set(root, new Map([...generated.matchAll(/export const (\w+):[^\n]+?= \{ namespace: "([^"]+)" \}/g)]
      .map((match) => [match[1], match[2]])));
  }
  const descriptors = DESCRIPTORS_BY_ROOT.get(root);
  if (!FACTS_BY_ROOT.has(root)) {
    FACTS_BY_ROOT.set(root, new Map());
  }
  const factsByFile = FACTS_BY_ROOT.get(root);
  const namespaces = new Set();
  const seen = new Set();
  const pending = entries.map((entry) => path.resolve(entry));
  // A nested provider owns its seed region even when an ancestor provider names the containing directory.
  const boundaries = boundaryPaths.map((entry) => path.resolve(entry))
    .filter((boundary) => !pending.some((entry) => entry.startsWith(boundary + path.sep)));
  let syntax;
  try {
    while (pending.length > 0) {
      const file = pending.pop();
      if (seen.has(file) || boundaries.some((boundary) => file === boundary || file.startsWith(boundary + path.sep))) {
        continue;
      }
      seen.add(file);
      if (!factsByFile.has(file)) {
        syntax ??= new API();
        factsByFile.set(file, fileFacts({ file, root, descriptors, syntax }));
      }
      const facts = factsByFile.get(file);
      for (const namespace of facts.namespaces) {
        namespaces.add(namespace);
      }
      if (followImports) {
        pending.push(...facts.imports);
      }
    }
  } finally {
    syntax?.close();
  }
  return { files: seen, namespaces: [...namespaces].sort() };
}

function fileFacts({ file, root, descriptors, syntax }) {
  if (!SOURCE_FILE.test(file)) {
    return { namespaces: [], imports: [] };
  }
  const lease = syntax.createSourceFile(file, readSource(file));
  const aliases = new Map();
  const namespaces = new Set();
  const imports = new Set();
  try {
    const source = lease.sourceFile;
    for (const statement of source.statements) {
      const bindings = ts.isImportDeclaration(statement) ? statement.importClause?.namedBindings : undefined;
      if (bindings && ts.isNamedImports(bindings)) {
        for (const binding of bindings.elements) {
          const namespace = descriptors.get((binding.propertyName ?? binding.name).text);
          if (namespace) {
            aliases.set(binding.name.text, namespace);
          }
        }
      }
    }
    visit(source);
  } finally {
    lease.dispose();
  }
  return { namespaces: [...namespaces], imports: [...imports] };

  function visit(node) {
    if (ts.isImportDeclaration(node)) {
      collectImport(node);
      return;
    }
    if (ts.isExportDeclaration(node) && node.moduleSpecifier) {
      collectExport(node);
      return;
    }
    if (ts.isCallExpression(node)) {
      collectCall(node);
    }
    node.forEachChild(visit);
  }

  function collectImport(node) {
    if (!isErasedImport(node.importClause)) {
      addImport(node.moduleSpecifier.text);
    }
  }

  function collectExport(node) {
    if (!isErasedExport(node)) {
      addImport(node.moduleSpecifier.text);
    }
  }

  function collectCall(node) {
    const argument = node.arguments[0];
    if (node.expression.kind === ts.SyntaxKind.ImportKeyword && argument
      && (ts.isStringLiteral(argument) || ts.isNoSubstitutionTemplateLiteral(argument))) {
      addImport(argument.text);
    }
    if (!ts.isIdentifier(node.expression) || !argument) {
      return;
    }
    if (node.expression.text === "useMessages" && ts.isIdentifier(argument)) {
      addNamespace(aliases.get(argument.text) ?? descriptors.get(argument.text));
    }
    if (node.expression.text === "useTranslations" && (ts.isStringLiteral(argument) || ts.isNoSubstitutionTemplateLiteral(argument))) {
      addNamespace(argument.text);
    }
  }

  function addNamespace(namespace) {
    if (namespace?.startsWith("Client.")) {
      namespaces.add(namespace.slice("Client.".length));
    }
  }

  function addImport(specifier) {
    const base = specifier.startsWith("@/") ? path.join(root, specifier.slice(2))
      : specifier.startsWith(".") ? path.resolve(path.dirname(file), specifier)
        : specifier.startsWith("@xsaas/") ? resolveSourceSpecifier({ specifier, context: resolveApplicationContext() }) : null;
    if (!base) {
      return;
    }
    const candidate = ["", ".ts", ".tsx", ".js", ".jsx", ".mjs", ".mts", "/index.ts", "/index.tsx"]
      .map((extension) => base + extension)
      .find((entry) => existsSync(entry) && statSync(entry).isFile());
    if (candidate) {
      imports.add(candidate);
    }
  }
}

function isErasedImport(clause) {
  const bindings = clause?.namedBindings;
  return clause?.isTypeOnly || (!clause?.name && bindings && ts.isNamedImports(bindings)
    && bindings.elements.length > 0 && bindings.elements.every((binding) => binding.isTypeOnly));
}

function isErasedExport(node) {
  const bindings = node.exportClause;
  return node.isTypeOnly || (bindings && ts.isNamedExports(bindings)
    && bindings.elements.length > 0 && bindings.elements.every((binding) => binding.isTypeOnly));
}

function readSource(file) {
  if (!CONTENT_BY_FILE.has(file)) {
    CONTENT_BY_FILE.set(file, readFileSync(file, "utf8"));
  }
  return CONTENT_BY_FILE.get(file);
}

/** The innermost route provider owns a directory; outer providers inspect only their own entries. */
export function scopeEntries({ scope, scopes, root = REPOSITORY_ROOT }) {
  const src = root;
  const boundaries = Object.values(scopes).flatMap((candidate) => [
    ...candidate.entryPaths, ...(candidate.boundaryPaths ?? []),
  ]).map((entry) => path.join(src, entry))
    .filter((entry) => existsSync(entry) && statSync(entry).isDirectory());
  return scope.entryPaths.flatMap((entry) => {
    const absolute = path.join(src, entry);
    if (!existsSync(absolute)) {
      return [];
    }
    if (!statSync(absolute).isDirectory()) {
      return [absolute];
    }
    return sourceFiles(absolute).filter((file) => !boundaries.some((boundary) => boundary.length > absolute.length
      && file.startsWith(`${boundary}${path.sep}`)));
  });
}
