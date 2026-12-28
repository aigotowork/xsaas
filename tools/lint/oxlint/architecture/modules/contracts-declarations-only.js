export const moduleContractsDeclarationsOnlyRule = {
  meta: {
    type: "problem",
    docs: { description: "Keep selected module contracts limited to types and literal protocol constants." },
    schema: [],
  },
  create(context) {
    return {
      Program(program) {
        for (const node of program.body) {
          if (!isContractStatement(node)) {
            context.report({ node, message: "Module contracts contain type/interface declarations, erased type imports/exports and literal const protocol values only. Put schema builders, functions, configuration and I/O in their implementation files." })
          }
        }
      },
    }
  },
}

function isContractStatement(node) {
  if (node.type === "TSInterfaceDeclaration" || node.type === "TSTypeAliasDeclaration") {
    return true
  }
  if (node.type === "ImportDeclaration") {
    return node.importKind === "type" || (node.specifiers.length > 0 && node.specifiers.every((specifier) => specifier.importKind === "type"))
  }
  if (node.type === "ExportNamedDeclaration") {
    if (node.declaration) {
      return isContractStatement(node.declaration)
    }
    return node.exportKind === "type" || (node.specifiers.length > 0 && node.specifiers.every((specifier) => specifier.exportKind === "type"))
  }
  if (node.type === "ExportAllDeclaration") {
    return node.exportKind === "type"
  }
  return node.type === "VariableDeclaration" && node.kind === "const" && !node.declare
    && node.declarations.every((declaration) => declaration.id.type === "Identifier" && isProtocolValue(declaration.init))
}

function isProtocolValue(node) {
  if (!node) {
    return false
  }
  if (node.type === "Literal") {
    return !node.regex
  }
  if (node.type === "TSAsExpression" || node.type === "TSSatisfiesExpression" || node.type === "ParenthesizedExpression") {
    return isProtocolValue(node.expression)
  }
  if (node.type === "UnaryExpression") {
    return ["+", "-"].includes(node.operator) && node.argument.type === "Literal" && typeof node.argument.value === "number"
  }
  if (node.type === "ArrayExpression") {
    return node.elements.every(isProtocolValue)
  }
  return node.type === "ObjectExpression" && node.properties.every((property) => property.type === "Property"
    && !property.computed && !property.method && property.kind === "init" && isProtocolValue(property.value))
}
