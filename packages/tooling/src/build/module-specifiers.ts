import { isExportDeclaration, isExternalModuleReference, isImportDeclaration, isImportEqualsDeclaration, isImportTypeNode, isLiteralTypeNode, isModuleDeclaration, isNamedExports, isNamedImports, isNoSubstitutionTemplateLiteral, isStringLiteral, SyntaxKind, type Node } from "typescript/ast";
import { API } from "typescript/sync";

/**
 * Runs `read` with a reader that lists the module specifiers a file imports, re-exports, `import()`s,
 * `require()`s, or augments with `declare module`. Opt into `runtimeOnly` for erased-type filtering.
 * The callback-only form retains the full document/compiler graph. Readers work only inside `read`.
 */
export function withModuleSpecifierReader<T>(options: ModuleSpecifierRead<T> | ModuleSpecifierReaderOptions<T>): T {
  const { read, runtimeOnly = false }: ModuleSpecifierReaderOptions<T> = typeof options === "function" ? { read: options } : options;
  const api = new API();

  try {
    return read((file) => {
      const retained = api.createSourceFileFromFile(file);

      try {
        const { imports, moduleAugmentations } = retained.sourceFile;

        return (runtimeOnly ? imports.filter(isRuntimeSpecifier) : [...imports, ...moduleAugmentations])
          .filter((node) => isStringLiteral(node) || isNoSubstitutionTemplateLiteral(node))
          .map((node) => node.text);
      } finally {
        retained.dispose();
      }
    });
  } finally {
    api.close();
  }
}

function isRuntimeSpecifier(specifier: Node): boolean {
  const parent = specifier.parent;
  if (isImportDeclaration(parent)) {
    const clause = parent.importClause;
    const bindings = clause?.namedBindings;
    return clause?.phaseModifier !== SyntaxKind.TypeKeyword
      && !(!clause?.name && bindings && isNamedImports(bindings)
        && bindings.elements.length > 0 && bindings.elements.every((binding) => binding.isTypeOnly));
  }
  if (isExportDeclaration(parent)) {
    const bindings = parent.exportClause;
    return !parent.isTypeOnly
      && !(bindings && isNamedExports(bindings)
        && bindings.elements.length > 0 && bindings.elements.every((binding) => binding.isTypeOnly));
  }
  if (isExternalModuleReference(parent) && isImportEqualsDeclaration(parent.parent)) {
    return !parent.parent.isTypeOnly;
  }
  return !isModuleDeclaration(parent) && !(isLiteralTypeNode(parent) && isImportTypeNode(parent.parent));
}

interface ModuleSpecifierRead<T> {
  (readSpecifiers: (file: string) => string[]): T;
}

interface ModuleSpecifierReaderOptions<T> {
  read: ModuleSpecifierRead<T>;
  runtimeOnly?: boolean;
}
