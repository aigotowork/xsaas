import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, extname, resolve } from "node:path";
import { isBuiltin } from "node:module";
import * as ts from "typescript/ast";
import { API } from "typescript/sync";
import { resolveSourceSpecifier } from "../../packages/tooling/src/application/context.mjs";
import { browserServerPath } from "../../tools/lint/oxlint/architecture/workspace-policy.mjs";

const CODE = /\.[cm]?[jt]sx?$/;
const FORBIDDEN = /^(?:next(?:\/|$)|node:|cloudflare:|server-only$|nuqs\/adapters\/next)/;

/** Follow real workspace value imports, preserving type erasure and literal lazy modules. */
export function browserGraph({ entry, context, enforceBrowser = true }) {
  const api = new API();
  const files = new Set();
  const violations = [];
  const pending = [entry];
  try {
    while (pending.length > 0) {
      const filename = resolveModule(pending.pop());
      if (files.has(filename)) {
        continue;
      }
      files.add(filename);
      if (enforceBrowser && browserServerPath(filename)) {
        violations.push(`${filename}: server implementation in browser closure`);
      }
      if (files.size > 2000) {
        throw new Error("Browser source graph exceeded its bounded fixture budget");
      }
      if (!CODE.test(filename)) {
        continue;
      }
      const text = readFileSync(filename, "utf8");
      const lease = api.createSourceFile(filename, text);
      try {
        const source = lease.sourceFile;
        for (const statement of source.statements) {
          if (!ts.isExpressionStatement(statement) || !ts.isStringLiteral(statement.expression)) {
            break;
          }
          if (enforceBrowser && statement.expression.text === "use server") {
            violations.push(`${filename}: use server`);
          }
        }
        visit(source);
      } finally {
        lease.dispose();
      }

      function visit(node) {
        if (ts.isImportDeclaration(node)) {
          const clause = node.importClause;
          const bindings = clause?.namedBindings;
          const erased = clause?.isTypeOnly || (!clause?.name && bindings && ts.isNamedImports(bindings)
            && bindings.elements.length > 0 && bindings.elements.every((item) => item.isTypeOnly));
          if (!erased) {
            edge(node.moduleSpecifier.text);
          }
          return;
        }
        if (ts.isExportDeclaration(node) && node.moduleSpecifier) {
          const bindings = node.exportClause;
          const erased = node.isTypeOnly || (bindings && ts.isNamedExports(bindings)
            && bindings.elements.length > 0 && bindings.elements.every((item) => item.isTypeOnly));
          if (!erased) {
            edge(node.moduleSpecifier.text);
          }
          return;
        }
        if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
          const specifier = node.arguments[0];
          if (ts.isStringLiteral(specifier) || ts.isNoSubstitutionTemplateLiteral(specifier)) {
            edge(specifier.text);
          } else if (enforceBrowser) {
            violations.push(`${filename}: computed import needs an explicit browser-safe loader map`);
          }
        }
        node.forEachChild(visit);
      }

      function edge(specifier) {
        if (enforceBrowser && (FORBIDDEN.test(specifier) || isBuiltin(specifier))) {
          violations.push(`${filename}: ${specifier}`);
          return;
        }
        const workspace = resolveSourceSpecifier({ specifier, context });
        if (workspace) {
          pending.push(workspace);
        } else if (specifier.startsWith(".")) {
          pending.push(resolve(dirname(filename), specifier));
        } else if (specifier.startsWith("@/")) {
          violations.push(`${filename}: unresolved legacy source alias ${specifier}`);
        }
      }
    }
  } finally {
    api.close();
  }
  return { files, violations };
}

function resolveModule(filename) {
  const candidates = [filename, ...[".ts", ".tsx", ".js", ".mjs", "/index.ts", "/index.tsx"].map((suffix) => filename + suffix)];
  if (/\.[cm]?jsx?$/.test(extname(filename))) {
    candidates.push(filename.replace(/\.[cm]?jsx?$/, ".ts"), filename.replace(/\.[cm]?jsx?$/, ".tsx"));
  }
  const target = candidates.find((candidate) => existsSync(candidate) && statSync(candidate).isFile());
  if (!target) {
    throw new Error(`Missing browser source: ${filename}. Generate the selected app inputs before verification.`);
  }
  return target;
}
