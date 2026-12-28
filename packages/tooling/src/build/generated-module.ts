import { createScanner, isCallExpression, isExportDeclaration, isIdentifier, isImportDeclaration, isImportEqualsDeclaration, isMetaProperty, isNoSubstitutionTemplateLiteral, isStringLiteral, ScriptTarget, SyntaxKind, type Node } from "typescript/ast";
import { API, DiagnosticCategory, ModuleKind } from "typescript/sync";

/** Check and rewrite the exact ESM dependency syntax that a generated-module loader consumes. */
export function generatedModuleSource({ code, imports }: GeneratedModuleInput): string {
  const targets = new Map<string, string>();
  for (const { specifier, target = specifier } of imports) {
    if (!specifier || !target || targets.has(specifier)) {
      throw new Error("generated-module.invalid-import-selection");
    }
    targets.set(specifier, target);
  }
  const spans = moduleImportSpans(code);
  let output = code;
  for (const span of spans.toReversed()) {
    const target = targets.get(span.specifier);
    if (target === undefined) {
      throw new Error(`generated-module.unselected-import at ${span.start}`);
    }
    output = output.slice(0, span.start) + JSON.stringify(target) + output.slice(span.end);
  }
  // Rewriting changes the bytes that Node loads. Check that final value again;
  // checking the compiler's earlier output would leave this writer unguarded.
  const allowed = new Set(targets.values());
  for (const span of moduleImportSpans(output)) {
    if (!allowed.has(span.specifier)) {
      throw new Error(`generated-module.unselected-import at ${span.start}`);
    }
  }
  return output;
}

function moduleImportSpans(code: string): ImportSpan[] {
  const api = new API();
  try {
    const parsed = api.transpileModule(code, {
      fileName: "generated.mjs", reportDiagnostics: true,
      compilerOptions: { allowJs: true, target: ScriptTarget.ESNext, module: ModuleKind.ESNext },
    });
    if (parsed.diagnostics?.some((diagnostic) => diagnostic.category === DiagnosticCategory.Error)) {
      throw new Error("generated-module.invalid-esm");
    }
    const lease = api.createSourceFile("generated.mjs", code);
    try {
      const source = lease.sourceFile;
      const spans: ImportSpan[] = [];
      function addSpecifier(node: Node): void {
        if (!(isStringLiteral(node) || isNoSubstitutionTemplateLiteral(node))) {
          throw new Error(`generated-module.unknown-import at ${node.getStart(source)}`);
        }
        // TS7's remote text decoder drops a leading BOM; getStart then skips
        // trivia against different text. Scan the AST range in the exact code
        // being rewritten, retaining BOM, comments and UTF-16 positions.
        const scanner = createScanner(true, source.languageVariant, code, node.pos, node.end - node.pos);
        const token = scanner.scan();
        if (token !== node.kind || scanner.getTokenEnd() !== node.end || scanner.getTokenValue() !== node.text) {
          throw new Error("generated-module.invalid-specifier-span");
        }
        spans.push({ specifier: node.text, start: scanner.getTokenStart(), end: scanner.getTokenEnd() });
      }
      function visit(node: Node): void {
        if (isImportDeclaration(node)) {
          addSpecifier(node.moduleSpecifier);
        }
        if (isExportDeclaration(node) && node.moduleSpecifier) {
          addSpecifier(node.moduleSpecifier);
        }
        if (isCallExpression(node) && node.expression.kind === SyntaxKind.ImportKeyword) {
          const specifier = node.arguments[0];
          if (!specifier) {
            throw new Error("generated-module.unknown-import");
          }
          addSpecifier(specifier);
        }
        if (isImportEqualsDeclaration(node) || isMetaProperty(node) ||
          (isIdentifier(node) && ["require", "module", "eval", "Function"].includes(node.text))) {
          throw new Error(`generated-module.unsupported-loader at ${node.getStart(source)}`);
        }
        node.forEachChild(visit);
      }
      visit(source);
      return spans.sort((left, right) => left.start - right.start);
    } finally {
      lease.dispose();
    }
  } finally {
    api.close();
  }
}

interface GeneratedModuleInput {
  code: string;
  imports: readonly { specifier: string; target?: string }[];
}

interface ImportSpan {
  specifier: string;
  start: number;
  end: number;
}
