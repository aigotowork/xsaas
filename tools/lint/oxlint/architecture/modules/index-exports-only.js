export const moduleIndexExportsOnlyRule = {
  meta: {
    type: "problem",
    docs: { description: "Keep selected module indexes limited to named import/export aggregation." },
    schema: [],
  },
  create(context) {
    return {
      Program(program) {
        const imported = new Set(program.body.filter((node) => node.type === "ImportDeclaration")
          .flatMap((node) => node.specifiers.map((specifier) => specifier.local.name)))
        for (const node of program.body) {
          const namedImport = node.type === "ImportDeclaration" && node.specifiers.length > 0
            && node.specifiers.every((specifier) => specifier.type === "ImportSpecifier")
          const namedExport = node.type === "ExportNamedDeclaration" && !node.declaration && node.specifiers.length > 0
            && node.specifiers.every((specifier) => specifier.type === "ExportSpecifier"
              && (specifier.exported.name ?? specifier.exported.value) !== "default"
              && (node.source || imported.has(specifier.local.name)))
          if (!namedImport && !namedExport) {
            context.report({ node, message: "Module indexes only aggregate named imports and exports. Move declarations, initialization and side-effect imports into the implementation; export public types explicitly." })
          }
        }
      },
    }
  },
}
