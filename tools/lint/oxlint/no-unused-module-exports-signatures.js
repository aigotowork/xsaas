import * as ts from "typescript/ast"
import {
  EXPORT_KIND_BOTH,
  EXPORT_KIND_TYPE,
  addEdge,
  createExportRecord,
  parseExportRecord,
} from "./no-unused-module-exports-model.js"
import {
  collectBindingNames,
  getDeclarationExportItems,
  getExportedName,
  getLeftmostEntityName,
  getLocalExportedName,
  getModuleSpecifierText,
  normalizePath,
  getQualifiedNameParts,
  isStringLiteralLike,
} from "./no-unused-module-exports-ast.js"

export function collectSignatureEdges({ sourceFile, resolveModule, edges, signatureEdges }) {
  const fileName = normalizePath(sourceFile.fileName)
  const { bindings, namespaces } = collectSignatureBindings({ sourceFile, resolveModule, fileName })

  function reference({ owner, name, shadowed, kind = EXPORT_KIND_TYPE }) {
    const parts = getQualifiedNameParts({ name })
    if (shadowed.has(parts[0])) {
      return
    }
    const target = parts.length > 1 && namespaces.has(parts[0])
      ? { fileName: namespaces.get(parts[0]), name: parts[1] }
      : bindings.get(parts[0])
    if (target) {
      addEdge({ edges: signatureEdges, fromFile: fileName, fromName: owner, toFile: target.fileName, toName: target.name, kind })
    }
  }

  function visit({ node, owner, shadowed = new Set() }) {
    if (node.typeParameters?.length) {
      shadowed = new Set([...shadowed, ...node.typeParameters.map((parameter) => parameter.name.text)])
    }
    if (ts.isTypeReferenceNode(node)) {
      reference({ owner, name: node.typeName, shadowed })
    } else if (ts.isTypeQueryNode(node)) {
      reference({ owner, name: node.exprName, shadowed, kind: EXPORT_KIND_BOTH })
    } else if (ts.isExpressionWithTypeArguments(node) && ts.isIdentifier(node.expression)) {
      reference({ owner, name: node.expression, shadowed })
    } else if (ts.isJSDocLink(node) && node.name) {
      reference({ owner, name: node.name, shadowed })
    } else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)
      && isStringLiteralLike(node.argument.literal) && node.qualifier) {
      const targetFile = resolveModule({ specifier: node.argument.literal.text, containingFile: fileName })
      if (targetFile) {
        addEdge({
          edges: signatureEdges,
          fromFile: fileName,
          fromName: owner,
          toFile: targetFile,
          toName: getLeftmostEntityName(node.qualifier),
          kind: EXPORT_KIND_TYPE,
        })
      }
    }
    // Explicit declaration types and linked API docs count; implementation bodies/initializers do not.
    node.forEachChild((child) => {
      if (child !== node.body && child !== node.initializer) {
        visit({ node: child, owner, shadowed })
      }
    })
    for (const doc of node.jsDoc ?? []) {
      visit({ node: doc, owner, shadowed })
    }
  }

  function visitDeclaration({ node, item }) {
    if (!ts.isVariableStatement(node)) {
      visit({ node, owner: item.name })
      return
    }
    for (const declaration of node.declarationList.declarations) {
      if (collectBindingNames({ name: declaration.name }).includes(item.name) && declaration.type) {
        visit({ node: declaration.type, owner: item.name })
      }
    }
  }

  for (const node of sourceFile.statements) {
    for (const item of getDeclarationExportItems(node)) {
      visitDeclaration({ node, item })
    }
    connectLocalSignatureExports({ node, bindings, edges, fileName })
  }
}

function collectSignatureBindings({ sourceFile, resolveModule, fileName }) {
  const bindings = new Map()
  const namespaces = new Map()
  for (const node of sourceFile.statements) {
    for (const item of getDeclarationExportItems(node)) {
      bindings.set(item.name, { fileName, name: item.name })
    }
    collectSignatureImport({ node, resolveModule, fileName, bindings, namespaces })
  }

  return { bindings, namespaces }
}

function collectSignatureImport({ node, resolveModule, fileName, bindings, namespaces }) {
  if (!ts.isImportDeclaration(node) || !node.importClause) {
    return
  }
  const targetFile = resolveModule({ specifier: getModuleSpecifierText(node), containingFile: fileName })
  if (!targetFile) {
    return
  }
  if (node.importClause.name) {
    bindings.set(node.importClause.name.text, { fileName: targetFile, name: "default" })
  }
  const named = node.importClause.namedBindings
  if (named && ts.isNamespaceImport(named)) {
    namespaces.set(named.name.text, targetFile)
  } else {
    for (const specifier of named?.elements ?? []) {
      bindings.set(specifier.name.text, { fileName: targetFile, name: getExportedName(specifier) })
    }
  }
}

function connectLocalSignatureExports({ node, bindings, edges, fileName }) {
  if (!ts.isExportDeclaration(node) || node.moduleSpecifier || !node.exportClause
    || !ts.isNamedExports(node.exportClause)) {
    return
  }
  for (const specifier of node.exportClause.elements) {
    const target = bindings.get(getLocalExportedName(specifier))
    if (target) {
      addEdge({
        edges,
        fromFile: fileName,
        fromName: specifier.name.text,
        toFile: target.fileName,
        toName: target.name,
        kind: EXPORT_KIND_BOTH,
      })
    }
  }
}

export function markPublicSignatureTypes({ exportsByFile, edges, signatureEdges, starEdges, usedExports, usage }) {
  function reachable({ roots, includeSignatures }) {
    const records = new Set()
    const pending = [...roots]
    while (pending.length > 0) {
      const record = pending.pop()
      if (records.has(record)) {
        continue
      }
      records.add(record)
      enqueueTargets({ record, pending, includeSignatures })
    }
    return records
  }

  function enqueueTargets({ record, pending, includeSignatures }) {
    const targets = [...(edges.get(record) ?? []), ...(includeSignatures ? signatureEdges.get(record) ?? [] : [])]
    for (const target of targets) {
      pending.push(createExportRecord(target))
    }
    const current = parseExportRecord(record)
    if (current.name === "*") {
      for (const name of exportsByFile.get(current.fileName)?.keys() ?? []) {
        pending.push(createExportRecord({ fileName: current.fileName, name }))
      }
    }
    for (const targetFile of starEdges.get(current.fileName)?.keys() ?? []) {
      pending.push(createExportRecord({ fileName: targetFile, name: current.name }))
    }
  }

  const usedByFile = new Map()
  for (const record of usedExports.keys()) {
    const { fileName } = parseExportRecord(record)
    const roots = usedByFile.get(fileName) ?? []
    roots.push(record)
    usedByFile.set(fileName, roots)
  }
  for (const [fileName, exports] of exportsByFile) {
    const roots = usedByFile.get(fileName) ?? []
    if (roots.length === 0) {
      continue
    }
    const publicRecords = reachable({ roots, includeSignatures: true })
    for (const [name, kind] of exports) {
      const record = createExportRecord({ fileName, name })
      if (kind === EXPORT_KIND_TYPE && !usedExports.has(record)
        && [...reachable({ roots: [record], includeSignatures: false })].some((target) => publicRecords.has(target))) {
        usage.markUsed({ fileName, name, usageKind: EXPORT_KIND_TYPE })
      }
    }
  }
}

