import path from "node:path"
import * as ts from "typescript/ast"
import { createStorybookAliases } from "../../storybook/aliases.ts"
import {
  EXPORT_KIND_BOTH,
  EXPORT_KIND_TYPE,
  EXPORT_KIND_VALUE,
  addEdge,
  addExport,
  addStarEdge,
  mergeExportKind,
} from "./no-unused-module-exports-model.js"

const RECORD_SEPARATOR = "\0"

export function collectBindingNames({ name, names = [] }) {
  if (ts.isIdentifier(name)) {
    names.push(name.text)
    return names
  }

  if (ts.isObjectBindingPattern(name) || ts.isArrayBindingPattern(name)) {
    for (const element of name.elements) {
      if (ts.isBindingElement(element)) {
        collectBindingNames({ name: element.name, names })
      }
    }
  }

  return names
}

function createExportItem({ name, kind }) {
  return { name, kind }
}

export function getDeclarationExportItems(declaration) {
  if (ts.isVariableStatement(declaration)) {
    return declaration.declarationList.declarations.flatMap((item) =>
      collectBindingNames({ name: item.name }).map((name) =>
        createExportItem({ name, kind: EXPORT_KIND_VALUE }),
      ),
    )
  }

  if (
    (ts.isFunctionDeclaration(declaration) ||
      ts.isClassDeclaration(declaration) ||
      ts.isInterfaceDeclaration(declaration) ||
      ts.isTypeAliasDeclaration(declaration) ||
      ts.isEnumDeclaration(declaration) ||
      ts.isModuleDeclaration(declaration)) &&
    declaration.name
  ) {
    return [createExportItem({ name: declaration.name.text, kind: getDeclarationExportKind(declaration) })]
  }

  return []
}

function getDeclarationExportKind(declaration) {
  if (ts.isInterfaceDeclaration(declaration) || ts.isTypeAliasDeclaration(declaration)) {
    return EXPORT_KIND_TYPE
  }

  if (ts.isClassDeclaration(declaration) || ts.isEnumDeclaration(declaration)) {
    return EXPORT_KIND_BOTH
  }

  return EXPORT_KIND_VALUE
}

function hasExportModifier(node) {
  return node.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword)
}

function hasDefaultModifier(node) {
  return node.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.DefaultKeyword)
}

// `typescript/ast` has no `isStringLiteralLike`.
export function isStringLiteralLike(node) {
  return ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)
}

export function getExportedName(specifier) {
  return (specifier.propertyName ?? specifier.name).text
}

export function getLocalExportedName(specifier) {
  return (specifier.propertyName ?? specifier.name).text
}

function getReExportedName(specifier) {
  return specifier.name.text
}

function getExportDeclarationKind({ node, specifier, localExportKinds }) {
  if (node.isTypeOnly || specifier?.isTypeOnly) {
    return EXPORT_KIND_TYPE
  }

  if (!node.moduleSpecifier && specifier) {
    return localExportKinds.get(getLocalExportedName(specifier)) ?? EXPORT_KIND_BOTH
  }

  return EXPORT_KIND_BOTH
}

function isImportLikeCall({ node, name }) {
  return (
    ts.isCallExpression(node) &&
    node.arguments.length === 1 &&
    isStringLiteralLike(node.arguments[0]) &&
    ((name === "import" && node.expression.kind === ts.SyntaxKind.ImportKeyword) ||
      (name === "require" && ts.isIdentifier(node.expression) && node.expression.text === "require"))
  )
}

export function getModuleSpecifierText(node) {
  return node.moduleSpecifier && isStringLiteralLike(node.moduleSpecifier)
    ? node.moduleSpecifier.text
    : undefined
}

function getImportClauseUsageKind(importClause) {
  return importClause?.isTypeOnly ? EXPORT_KIND_TYPE : EXPORT_KIND_VALUE
}

function getImportSpecifierUsageKind({ importClause, specifier }) {
  return importClause?.isTypeOnly || specifier.isTypeOnly
    ? EXPORT_KIND_TYPE
    : EXPORT_KIND_VALUE
}

export function getLeftmostEntityName(name) {
  if (ts.isIdentifier(name)) {
    return name.text
  }

  if (ts.isQualifiedName(name)) {
    return getLeftmostEntityName(name.left)
  }

  return undefined
}

export function getQualifiedNameParts({ name, parts = [] }) {
  if (ts.isIdentifier(name)) {
    parts.push(name.text)
    return parts
  }

  if (ts.isQualifiedName(name)) {
    getQualifiedNameParts({ name: name.left, parts })
    parts.push(name.right.text)
  }

  return parts
}

function isNamespaceImportIdentifier({ node, parent }) {
  return parent ? ts.isNamespaceImport(parent) && parent.name === node : false
}

function isHandledNamespaceMemberExpression({ node, parent }) {
  return (
    (parent ? ts.isPropertyAccessExpression(parent) && parent.expression === node : false) ||
    (parent ? ts.isElementAccessExpression(parent) && parent.expression === node : false) ||
    (parent ? ts.isQualifiedName(parent) && parent.left === node : false)
  )
}

export function createModuleResolver({ api, moduleResolver, internalFiles, sourceFiles }) {
  const resolutionCache = new Map()
  const requests = new Map()

  // Static imports and re-exports are independent; resolve them in one native API batch.
  // Dynamic imports, require and import types retain the same cached native fallback.
  for (const sourceFile of sourceFiles) {
    const containingDirectory = path.dirname(normalizePath(sourceFile.fileName))
    for (const node of sourceFile.statements) {
      const specifier = getModuleSpecifierText(node)
      if (specifier) {
        const cacheKey = `${containingDirectory}${RECORD_SEPARATOR}${specifier}`
        if (!requests.has(cacheKey)) {
          requests.set(cacheKey, moduleResolver.resolveModuleName.gen(specifier, containingDirectory))
        }
      }
    }
  }
  const resolutions = api.batch(...requests.values())
  let index = 0
  for (const cacheKey of requests.keys()) {
    resolutionCache.set(cacheKey, resolutions[index])
    index += 1
  }

  function resolveModuleName({ specifier, containingDirectory }) {
    const cacheKey = `${containingDirectory}${RECORD_SEPARATOR}${specifier}`
    if (!resolutionCache.has(cacheKey)) {
      resolutionCache.set(cacheKey, moduleResolver.resolveModuleName(specifier, containingDirectory))
    }
    return resolutionCache.get(cacheKey)
  }

  function resolveSource({ specifier, containingFile }) {
    const resolvedModule = resolveModuleName({
      specifier,
      containingDirectory: path.dirname(containingFile),
    }).resolvedModule
    if (!resolvedModule || resolvedModule.isExternalLibraryImport) {
      return undefined
    }

    return normalizePath(resolvedModule.resolvedFileName)
  }
  function resolveModule(input) {
    const resolved = resolveSource(input)
    return internalFiles.has(resolved) ? resolved : undefined
  }
  return { resolveModule, resolveSource }
}

export function normalizePath(filePath) {
  return path.resolve(filePath).replaceAll(path.sep, "/")
}

export function createStorybookModuleResolver({ moduleFiles, resolveSource: resolveProgramSource }) {
  const internalFiles = new Set(moduleFiles)
  const replacements = new Map()
  const { resolveStorybookEffect, resolveStorybookAlias } = createStorybookAliases({
    resolveSource({ specifier, importer }) {
      return importer ? resolveProgramSource({ specifier, containingFile: importer }) : undefined
    },
  })

  return function resolveRuntimeModule({ specifier, containingFile }) {
    const key = `${containingFile}${RECORD_SEPARATOR}${specifier}`
    if (!replacements.has(key)) {
      // Read the same pure host relation as Vite; never evaluate main/config or exempt a preview file.
      const effect = resolveStorybookEffect({ source: specifier, importer: containingFile })
      const replacement = effect ?? resolveStorybookAlias({ source: specifier, importer: containingFile })
      const targetFile = replacement ? normalizePath(replacement) : undefined
      replacements.set(key, targetFile && internalFiles.has(targetFile) ? targetFile : undefined)
    }
    return replacements.get(key)
  }
}

export function collectExports({ sourceFile, resolveModule, exportsByFile, edges, starEdges, shouldIgnore }) {
  const fileName = normalizePath(sourceFile.fileName)
  const localExportKinds = new Map()

  sourceFile.forEachChild((node) => {
    for (const item of getDeclarationExportItems(node)) {
      localExportKinds.set(item.name, mergeExportKind({ currentKind: localExportKinds.get(item.name), nextKind: item.kind }))
    }
  })

  sourceFile.forEachChild((node) => {
    if (hasExportModifier(node) && !hasDefaultModifier(node)) {
      for (const item of getDeclarationExportItems(node)) {
        addExport({ exportsByFile, fileName, name: item.name, kind: item.kind, shouldIgnore })
      }
    }

    if (hasExportModifier(node) && hasDefaultModifier(node)) {
      addExport({ exportsByFile, fileName, name: "default", kind: getDeclarationExportKind(node), shouldIgnore })
    }

    if (!ts.isExportDeclaration(node)) {
      return
    }

    collectReExports({ node, fileName, resolveModule, exportsByFile, edges, starEdges, shouldIgnore, localExportKinds })
  })
}

function collectReExports({ node, fileName, resolveModule, exportsByFile, edges, starEdges, shouldIgnore, localExportKinds }) {
  const moduleSpecifier = getModuleSpecifierText(node)
  const targetFile = moduleSpecifier ? resolveModule({ specifier: moduleSpecifier, containingFile: fileName }) : undefined
  if (!node.exportClause) {
    if (targetFile) {
      addStarEdge({
        starEdges,
        fromFile: fileName,
        toFile: targetFile,
        kind: node.isTypeOnly ? EXPORT_KIND_TYPE : EXPORT_KIND_BOTH,
      })
    }
    return
  }

  if (ts.isNamespaceExport(node.exportClause)) {
    const exportedName = node.exportClause.name.text
    const exportKind = node.isTypeOnly ? EXPORT_KIND_TYPE : EXPORT_KIND_VALUE
    addExport({ exportsByFile, fileName, name: exportedName, kind: exportKind, shouldIgnore })
    if (targetFile) {
      addEdge({ edges, fromFile: fileName, fromName: exportedName, toFile: targetFile, toName: "*", kind: exportKind })
    }
    return
  }

  for (const specifier of node.exportClause.elements) {
    const exportedName = getReExportedName(specifier)
    const exportKind = getExportDeclarationKind({ node, specifier, localExportKinds })
    addExport({ exportsByFile, fileName, name: exportedName, kind: exportKind, shouldIgnore })
    if (targetFile) {
      addEdge({
        edges,
        fromFile: fileName,
        fromName: exportedName,
        toFile: targetFile,
        toName: getExportedName(specifier),
        kind: exportKind,
      })
    }
  }
}

function collectViteServers(sourceFile) {
  const factories = new Set(sourceFile.statements.flatMap(viteFactoryNames))
  const servers = new Set()
  for (const node of sourceFile.statements) {
    if (!ts.isVariableStatement(node)) {
      continue
    }
    for (const declaration of node.declarationList.declarations) {
      const initializer = declaration.initializer
      const call = initializer && ts.isAwaitExpression(initializer) ? initializer.expression : undefined
      if (ts.isIdentifier(declaration.name) && call && ts.isCallExpression(call)
        && ts.isIdentifier(call.expression) && factories.has(call.expression.text)) {
        servers.add(declaration.name.text)
      }
    }
  }
  return servers
}

function viteFactoryNames(node) {
  if (!ts.isImportDeclaration(node) || getModuleSpecifierText(node) !== "vite" || node.importClause?.isTypeOnly) {
    return []
  }
  const bindings = node.importClause?.namedBindings
  if (!bindings || !ts.isNamedImports(bindings)) {
    return []
  }
  return bindings.elements
    .filter((specifier) => !specifier.isTypeOnly && getExportedName(specifier) === "createServer")
    .map((specifier) => specifier.name.text)
}

export function collectImportUsage({ sourceFile, resolveModule, resolveRuntimeModule, usage, options, moduleFiles }) {
  const fileName = normalizePath(sourceFile.fileName)
  const namespaceImports = new Map()
  const viteServers = collectViteServers(sourceFile)
  markDrizzleSchemaUsage({ sourceFile, moduleFiles, usage })

  function importTargets({ specifier, usageKind }) {
    const targetFile = resolveModule({ specifier, containingFile: fileName })
    const runtimeFile = usageKind & EXPORT_KIND_VALUE ? resolveRuntimeModule({ specifier, containingFile: fileName }) : undefined
    return [...new Set([targetFile, runtimeFile].filter(Boolean))]
  }

  function markNamespaceMember({ alias, name, usageKind }) {
    const namespaceImport = namespaceImports.get(alias)
    if (!namespaceImport) {
      return false
    }
    for (const targetFile of namespaceImport.targetFiles) {
      usage.markUsed({ fileName: targetFile, name, usageKind })
    }
    return true
  }

  function markNamespaceObject(alias) {
    const namespaceImport = namespaceImports.get(alias)
    if (!namespaceImport) {
      return false
    }
    for (const targetFile of namespaceImport.targetFiles) {
      usage.markAllExports({ fileName: targetFile, usageKind: namespaceImport.usageKind })
    }
    return true
  }

  function markStaticImport(node) {
    if (!ts.isImportDeclaration(node)) {
      return
    }
    const moduleSpecifier = getModuleSpecifierText(node)
    if (!moduleSpecifier || !node.importClause) {
      return
    }

    const usageKind = getImportClauseUsageKind(node.importClause)
    const targetFiles = importTargets({ specifier: moduleSpecifier, usageKind })
    if (node.importClause.name) {
      for (const targetFile of targetFiles) {
        usage.markUsed({ fileName: targetFile, name: "default", usageKind })
      }
    }
    if (!node.importClause.namedBindings) {
      return
    }
    if (ts.isNamespaceImport(node.importClause.namedBindings)) {
      namespaceImports.set(node.importClause.namedBindings.name.text, {
        targetFiles,
        usageKind,
      })
      return
    }
    for (const specifier of node.importClause.namedBindings.elements) {
      const specifierKind = getImportSpecifierUsageKind({ importClause: node.importClause, specifier })
      for (const targetFile of importTargets({ specifier: moduleSpecifier, usageKind: specifierKind })) {
        usage.markUsed({ fileName: targetFile, name: (specifier.propertyName ?? specifier.name).text, usageKind: specifierKind })
      }
    }
  }

  function markRuntimeImport(node) {
    markGlobImports({ node, fileName, rootDir: options.rootDir, moduleFiles, usage })
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)
      && node.expression.name.text === "ssrLoadModule" && ts.isIdentifier(node.expression.expression)
      && viteServers.has(node.expression.expression.text) && node.arguments.length > 0
      && isStringLiteralLike(node.arguments[0])) {
      const id = node.arguments[0].text
      const specifier = id.startsWith("/") ? path.resolve(options.rootDir, "." + id) : id
      const targetFile = resolveModule({ specifier, containingFile: fileName })
      if (targetFile) {
        usage.markAllExports({ fileName: targetFile, usageKind: EXPORT_KIND_VALUE })
      }
    }
    if (isImportLikeCall({ node, name: "import" })) {
      for (const targetFile of importTargets({ specifier: node.arguments[0].text, usageKind: EXPORT_KIND_VALUE })) {
        usage.markAllExports({ fileName: targetFile, usageKind: EXPORT_KIND_VALUE })
      }
    }
  }

  function markRequireImport({ node, parent }) {
    if (!isImportLikeCall({ node, name: "require" })) {
      return
    }
    const targetFiles = importTargets({ specifier: node.arguments[0].text, usageKind: EXPORT_KIND_VALUE })
    if (targetFiles.length === 0) {
      return
    }

    if (parent && ts.isVariableDeclaration(parent) && ts.isObjectBindingPattern(parent.name)) {
      markRequiredBindings({ bindings: parent.name.elements, targetFiles })
      return
    }
    if (parent && ts.isVariableDeclaration(parent) && ts.isIdentifier(parent.name)) {
      namespaceImports.set(parent.name.text, { targetFiles, usageKind: EXPORT_KIND_VALUE })
      return
    }
    for (const targetFile of targetFiles) {
      usage.markAllExports({ fileName: targetFile, usageKind: EXPORT_KIND_VALUE })
    }
  }

  function markRequiredBindings({ bindings, targetFiles }) {
    for (const element of bindings) {
      if (!ts.isBindingElement(element) || !ts.isIdentifier(element.name)) {
        continue
      }
      const importName = element.propertyName && ts.isIdentifier(element.propertyName)
        ? element.propertyName.text
        : element.name.text
      for (const targetFile of targetFiles) {
        usage.markUsed({ fileName: targetFile, name: importName, usageKind: EXPORT_KIND_VALUE })
      }
    }
  }

  function markNamespaceUsage({ node, parent }) {
    if (ts.isPropertyAccessExpression(node) && ts.isIdentifier(node.expression)) {
      markNamespaceMember({
        alias: node.expression.text,
        name: node.name.text,
        usageKind: namespaceImports.get(node.expression.text)?.usageKind ?? EXPORT_KIND_BOTH,
      })
    }
    if (ts.isElementAccessExpression(node) && ts.isIdentifier(node.expression)) {
      markNamespaceElement(node)
    }
    if (ts.isQualifiedName(node)) {
      const parts = getQualifiedNameParts({ name: node })
      if (parts.length >= 2) {
        markNamespaceMember({ alias: parts[0], name: parts[1], usageKind: EXPORT_KIND_TYPE })
      }
    }
    if (ts.isIdentifier(node) && !isNamespaceImportIdentifier({ node, parent })
      && !isHandledNamespaceMemberExpression({ node, parent })) {
      markNamespaceObject(node.text)
    }
  }

  function markNamespaceElement(node) {
    const namespaceImport = namespaceImports.get(node.expression.text)
    if (namespaceImport) {
      if (isStringLiteralLike(node.argumentExpression) || ts.isNumericLiteral(node.argumentExpression)) {
        for (const targetFile of namespaceImport.targetFiles) {
          usage.markUsed({ fileName: targetFile, name: node.argumentExpression.text, usageKind: namespaceImport.usageKind })
        }
      } else {
        for (const targetFile of namespaceImport.targetFiles) {
          usage.markAllExports({ fileName: targetFile, usageKind: namespaceImport.usageKind })
        }
      }
    }
  }

  function markImportType(node) {
    if (!ts.isImportTypeNode(node) || !ts.isLiteralTypeNode(node.argument)
      || !isStringLiteralLike(node.argument.literal)) {
      return
    }
    const targetFile = resolveModule({ specifier: node.argument.literal.text, containingFile: fileName })
    if (!targetFile) {
      return
    }
    if (node.qualifier) {
      const importName = getLeftmostEntityName(node.qualifier)
      if (importName) {
        usage.markUsed({ fileName: targetFile, name: importName, usageKind: EXPORT_KIND_TYPE })
      }
      return
    }
    usage.markAllExports({ fileName: targetFile, usageKind: EXPORT_KIND_TYPE })
  }

  function visit({ node, parent }) {
    markStaticImport(node)
    markRuntimeImport(node)
    markRequireImport({ node, parent })
    markNamespaceUsage({ node, parent })
    markImportType(node)
    node.forEachChild((child) => visit({ node: child, parent: node }))
  }

  visit({ node: sourceFile })
}

function markDrizzleSchemaUsage({ sourceFile, moduleFiles, usage }) {
  if (!/^drizzle\.config\.[cm]?[jt]s$/u.test(path.basename(sourceFile.fileName))) {
    return
  }
  const factories = new Set(sourceFile.statements.flatMap((node) => {
    if (!ts.isImportDeclaration(node) || getModuleSpecifierText(node) !== "drizzle-kit" || node.importClause?.isTypeOnly
      || !node.importClause?.namedBindings || !ts.isNamedImports(node.importClause.namedBindings)) {
      return []
    }
    return node.importClause.namedBindings.elements
      .filter((specifier) => !specifier.isTypeOnly && getExportedName(specifier) === "defineConfig")
      .map((specifier) => specifier.name.text)
  }))
  for (const node of sourceFile.statements) {
    if (!ts.isExportAssignment(node) || node.isExportEquals || !ts.isCallExpression(node.expression)
      || !ts.isIdentifier(node.expression.expression) || !factories.has(node.expression.expression.text)) {
      continue
    }
    const config = node.expression.arguments[0]
    if (!config || !ts.isObjectLiteralExpression(config) || config.properties.some((property) => ts.isSpreadAssignment(property) || (property.name && ts.isComputedPropertyName(property.name)))) {
      continue
    }
    const schema = config.properties.findLast((property) => ts.isPropertyAssignment(property) && property.name.text === "schema")?.initializer
    const literals = schema && ts.isArrayLiteralExpression(schema) ? schema.elements : [schema]
    if (!literals.length || literals.some((item) => !item || !isStringLiteralLike(item))) {
      continue
    }
    const patterns = literals.map((item) => ({ negative: item.text.startsWith("!"), value: normalizePath(path.resolve(path.dirname(sourceFile.fileName), item.text.replace(/^!/u, ""))) }))
    for (const fileName of moduleFiles) {
      if (patterns.some((pattern) => !pattern.negative && path.matchesGlob(fileName, pattern.value))
        && !patterns.some((pattern) => pattern.negative && path.matchesGlob(fileName, pattern.value))) {
        // Drizzle enumerates Object.values of exactly these schema modules.
        // Types and unrelated sibling modules are not part of that namespace.
        usage.markAllExports({ fileName, usageKind: EXPORT_KIND_VALUE })
      }
    }
  }
}

function markGlobImports({ node, fileName, rootDir, moduleFiles, usage }) {
  if (!isImportMetaGlob(node)) {
    return
  }
  const resolved = resolveGlobPatterns({ node, fileName, rootDir })
  if (!resolved) {
    return
  }
  const settings = node.arguments[1]
  if (settings && (!ts.isObjectLiteralExpression(settings) || settings.properties.some(ts.isSpreadAssignment))) {
    return
  }
  const selection = globImportSelection(settings)
  if (selection === null) {
    return
  }
  for (const targetFile of moduleFiles) {
    if (!resolved.some((item) => !item.negative && path.matchesGlob(targetFile, item.value))
      || resolved.some((item) => item.negative && path.matchesGlob(targetFile, item.value))) {
      continue
    }
    if (selection && selection.initializer.text !== "*") {
      usage.markUsed({ fileName: targetFile, name: selection.initializer.text, usageKind: EXPORT_KIND_VALUE })
    } else {
      usage.markAllExports({ fileName: targetFile, usageKind: EXPORT_KIND_VALUE })
    }
  }
}

function isImportMetaGlob(node) {
  return ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)
    && node.expression.name.text === "glob" && ts.isMetaProperty(node.expression.expression)
    && node.expression.expression.keywordToken === ts.SyntaxKind.ImportKeyword
    && node.expression.expression.name.text === "meta"
}

function resolveGlobPatterns({ node, fileName, rootDir }) {
  const pattern = node.arguments[0]
  const literals = pattern && ts.isArrayLiteralExpression(pattern) ? pattern.elements : [pattern]
  if (!literals.length || literals.some((item) => !item || !isStringLiteralLike(item))) {
    return
  }
  const patterns = literals.map((item) => item.text).map((value) => ({ negative: value.startsWith("!"), value: value.replace(/^!/, "") }))
  if (patterns.some((item) => !item.value.startsWith(".") && !item.value.startsWith("/"))) {
    return
  }
  return patterns.map((item) => ({ ...item, value: normalizePath(item.value.startsWith("/")
    ? path.resolve(rootDir, "." + item.value) : path.resolve(path.dirname(fileName), item.value)) }))
}

function globImportSelection(settings) {
  const selection = settings?.properties.find((property) => ts.isPropertyAssignment(property) && property.name.text === "import")
  if (selection && !isStringLiteralLike(selection.initializer)) {
    return null
  }
  return selection
}
