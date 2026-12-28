import { readFileSync, statSync } from "node:fs"
import { builtinModules } from "node:module"
import path from "node:path"
import * as ts from "typescript/ast"
import { API } from "typescript/sync"

const SOURCE_EXTENSIONS = [".ts", ".tsx", ".mts", ".cts", ".js", ".jsx", ".mjs", ".cjs"]
const ASSET_EXTENSIONS = new Set([".css", ".scss", ".sass", ".json", ".svg", ".png", ".jpg", ".jpeg", ".gif", ".webp", ".avif", ".ico", ".woff", ".woff2"])
const NODE_BUILTINS = new Set(builtinModules.map((name) => name.replace(/^node:/, "")))
const IO_MODULES = new Set(["async_hooks", "child_process", "cluster", "dgram", "dns", "fs", "http", "http2", "https", "inspector", "net", "readline", "repl", "tls", "worker_threads"])
const REQUEST_MODULES = new Set(["next/headers", "next/server", "next/cache"])
const TEST_FILE_PATTERN = /(?:^|[/])(?:tests|__tests__|fixtures|__fixtures__)[/]|[.](?:test|spec|fixture)[.][cm]?[jt]sx?$/
// Start before Oxlint reserves its worker address space; parse leases are disposed below.
const typescriptApi = new API()
const moduleBoundaryCache = new Map()

export function sourceLocation(filename) {
  const absolute = path.resolve(filename).replaceAll(path.sep, "/")
  const sourceIndex = absolute.lastIndexOf("/src/")
  if (sourceIndex === -1) {
    return null
  }
  const root = absolute.slice(0, sourceIndex + 5)
  const physicalRelative = absolute.slice(sourceIndex + 5)
  const workspace = absolute.match(/^(.*)\/(packages\/([^/]+)\/src|apps\/([^/]+)\/[^/]+\/src)\//)
  const packageName = workspace?.[3]
  return {
    absolute, root, physicalRelative, packageName,
    workspaceRoot: workspace?.[1],
    relative: boundaryRolePath({ packageName, relative: physicalRelative }),
  }
}

/** Classify package-owned roles once; rules use roles while resolution keeps physical paths. */
function boundaryRolePath({ packageName, relative }) {
  if (packageName === "saas-server") {
    return relative
      .replace(/^modules\/([^/]+)\/repository(?=\/|$)/, "repo/$1")
      .replace(/^modules\/[^/]+\/storage(?=\/|$)/, "db")
      .replace(/^modules\/([^/]+)\/schemas(?=\/|$)/, "schemas/$1")
      .replace(/^modules\/administration(?=\/|$)/, "lib/admin")
      .replace(/^modules\/identity\/auth(?=\/|$)/, "lib/auth")
      .replace(/^modules\/identity(?=\/|$)/, "lib/auth")
      .replace(/^modules\/content\/blog-routing(?=[.][cm]?[jt]sx?$|$)/, "lib/blog-routing")
      .replace(/^modules(?=\/|$)/, "lib")
      .replace(/^composition(?=\/|$)/, "application")
      .replace(/^runtime\/storage\/(schema|common-columns)(?=[.][cm]?[jt]sx?$|$)/, "db/$1")
      .replace(/^runtime\/storage(?=\/|$)/, "repo/query")
      .replace(/^runtime\/http(?=\/|$)/, "api")
      .replace(/^runtime\/operation(?=\/|$)/, "lib/api")
      .replace(/^runtime\/utils(?=\/|$)/, "utils")
      .replace(/^contracts\/schemas(?=\/|$)/, "schemas")
      .replace(/^contracts\/(validation|action-error)(?=[.][cm]?[jt]sx?$|$)/, "lib/$1")
  }
  if (packageName === "tooling") {
    return relative.replace(/^application(?=\/|$)/, "tooling/application")
  }
  if (packageName === "ui") {
    return "design-system/" + relative
  }
  if (packageName === "saas-client" || packageName === "saas-admin") {
    return relative.replace(/^runtime\/state(?=\/|$)/, "state")
  }
  if (packageName === "saas-cloudflare") {
    return relative.replace(/^database(?=\/|$)/, "db").replace(/^composition(?=\/|$)/, "application")
  }
  return relative
}

export function importedRole({ source, specifier }) {
  const target = localImportPath({ source, specifier })
  return target ? sourceLocation(resolveModuleFile(target) ?? target)?.relative ?? null : null
}

export function isTestSource(filename) {
  return TEST_FILE_PATTERN.test(filename)
}

export function localImportPath({ source, specifier }) {
  const workspace = specifier.match(/^@xsaas\/([^/]+)(?:\/(.*))?$/)
  if (workspace && source.workspaceRoot) {
    const [, name, subpath = "index.ts"] = workspace
    if (name === "app") {
      const app = source.absolute.match(/\/apps\/([^/]+)\//)?.[1] ?? process.env.XSAAS_APP
      return app && /^[a-z][a-z0-9-]*$/.test(app)
        ? path.posix.resolve(source.workspaceRoot, "apps", app, subpath)
        : null
    }
    return path.posix.resolve(source.workspaceRoot, "packages", name, "src", subpath)
  }
  if (specifier.startsWith("@/")) {
    return path.posix.resolve(source.root, specifier.slice(2))
  }
  if (specifier.startsWith("./") || specifier.startsWith("../")) {
    return path.posix.resolve(path.posix.dirname(source.absolute), specifier)
  }
  return null
}

export function isNodeCapability(specifier) {
  return specifier.startsWith("node:") || NODE_BUILTINS.has(specifier)
}

export function isRuntimeIo(specifier) {
  const builtin = specifier.replace(/^node:/, "").split("/")[0]
  return IO_MODULES.has(builtin) || specifier.startsWith("cloudflare:") || REQUEST_MODULES.has(specifier) || specifier === "server-only"
}

export function isClientEntry(program) {
  return hasDirective({ statements: program.body, directive: "use client" })
}

export function directModuleBoundary(filename) {
  const candidate = resolveModuleFile(filename)
  return candidate ? readModuleBoundary(candidate) : null
}

function resolveModuleFile(filename) {
  if (!filename) {
    return null
  }
  return moduleBoundaryCandidates(filename).find(isModuleFile) ?? null
}

function moduleBoundaryCandidates(filename) {
  const candidates = [filename]
  const extension = path.posix.extname(filename)
  if (ASSET_EXTENSIONS.has(extension)) {
    return []
  }
  if (!SOURCE_EXTENSIONS.includes(extension)) {
    candidates.push(...SOURCE_EXTENSIONS.map((suffix) => filename + suffix))
    candidates.push(...SOURCE_EXTENSIONS.map((suffix) => path.posix.join(filename, "index" + suffix)))
  } else if (/^[.][cm]?jsx?$/.test(extension)) {
    const stem = filename.slice(0, -extension.length)
    candidates.push(...SOURCE_EXTENSIONS.filter((suffix) => suffix.includes("t")).map((suffix) => stem + suffix))
  }
  return candidates
}

function isModuleFile(filename) {
  try {
    return statSync(filename).isFile()
  } catch (error) {
    if (error.code === "ENOENT" || error.code === "ENOTDIR") {
      return false
    }
    throw error
  }
}

function readModuleBoundary(candidate) {
  const text = readFileSync(candidate, "utf8")
  const cached = moduleBoundaryCache.get(candidate)
  if (cached?.text === text) {
    return cached.boundary
  }
  // Without either marker or an escape, a string literal cannot decode to a boundary marker.
  if (!text.includes("server-only") && !text.includes("use server") && !text.includes(String.fromCharCode(92))) {
    const boundary = { filename: candidate, serverOnly: false, serverAction: false }
    moduleBoundaryCache.set(candidate, { text, boundary })
    return boundary
  }
  const lease = typescriptApi.createSourceFile(candidate, text)
  try {
    const sourceFile = lease.sourceFile
    const serverOnly = sourceFile.statements.some((statement) => ts.isImportDeclaration(statement) && !statement.importClause && ts.isStringLiteral(statement.moduleSpecifier) && statement.moduleSpecifier.text === "server-only")
    let serverAction = false
    for (const statement of sourceFile.statements) {
      if (!ts.isExpressionStatement(statement) || !ts.isStringLiteral(statement.expression)) {
        break
      }
      if (statement.expression.text === "use server") {
        serverAction = true
      }
    }
    const boundary = { filename: candidate, serverOnly, serverAction }
    moduleBoundaryCache.set(candidate, { text, boundary })
    return boundary
  } finally {
    lease.dispose()
  }
}

// Every rule consumes the same syntax edges; no dependency graph or transitive inference.
export function importVisitor({ context, check }) {
  function inspect({ node, source, typeOnly = false }) {
    const specifier = staticSpecifier(source)
    if (specifier !== null) {
      const message = check({ specifier, typeOnly })
      if (message) {
        context.report({ node: source ?? node, message })
      }
    }
  }
  return {
    ImportDeclaration(node) {
      const typeOnly = node.importKind === "type" || (node.specifiers.length > 0 && node.specifiers.every((specifier) => specifier.type === "ImportSpecifier" && specifier.importKind === "type"))
      inspect({ node, source: node.source, typeOnly })
    },
    ExportNamedDeclaration(node) {
      const typeOnly = node.exportKind === "type" || (node.specifiers.length > 0 && node.specifiers.every((specifier) => specifier.exportKind === "type"))
      inspect({ node, source: node.source, typeOnly })
    },
    ExportAllDeclaration(node) {
      inspect({ node, source: node.source, typeOnly: node.exportKind === "type" })
    },
    ImportExpression(node) {
      inspect({ node, source: node.source })
    },
    TSImportType(node) {
      inspect({ node, source: node.source, typeOnly: true })
    },
    TSImportEqualsDeclaration(node) {
      if (node.moduleReference.type === "TSExternalModuleReference") {
        inspect({ node, source: node.moduleReference.expression, typeOnly: node.importKind === "type" })
      }
    },
  }
}

function staticSpecifier(node) {
  if (node?.type === "Literal" && typeof node.value === "string") {
    return node.value
  }
  if (node?.type === "TemplateLiteral" && node.expressions.length === 0) {
    return node.quasis[0].value.cooked
  }
  return null
}

function hasDirective({ statements, directive }) {
  for (const statement of statements) {
    if (statement.type !== "ExpressionStatement" || statement.expression.type !== "Literal" || typeof statement.expression.value !== "string") {
      return false
    }
    if (statement.expression.value === directive) {
      return true
    }
  }
  return false
}
