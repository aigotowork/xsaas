import { directModuleBoundary, importVisitor, isTestSource, localImportPath, sourceLocation } from "../import-boundaries.js"

const SOURCE_EXTENSION = /[.][cm]?[jt]sx?$/

export const modulePublicEntryImportsRule = {
  meta: {
    type: "problem",
    docs: { description: "Consume selected modules through their index and keep internal imports off that index." },
    schema: [{ type: "object", properties: { modules: { type: "array", minItems: 1, uniqueItems: true, items: { type: "string", pattern: "^[a-zA-Z0-9_-]+(?:/[a-zA-Z0-9_-]+)*$" } } }, required: ["modules"], additionalProperties: false }],
  },
  create(context) {
    const source = sourceLocation(context.filename)
    if (!source || isTestSource(source.relative)) {
      return {}
    }
    const modules = configuredModules({ context, source })
    return importVisitor({ context, check: ({ specifier }) => publicEntryViolation({ source, specifier, modules }) })
  },
}

function configuredModules({ context, source }) {
  return [...(context.options[0]?.modules ?? [])]
    .sort((left, right) => right.length - left.length)
    .map((modulePath) => {
      const directory = modulePath.startsWith("packages/") && source.workspaceRoot ? source.workspaceRoot + "/" + modulePath : source.root + modulePath
      const entry = sourceLocation(directory + "/index.ts")
      return { directory, entry, role: entry?.relative.replace(/\/index[.]ts$/, ""), modulePath }
    })
}

function publicEntryViolation({ source, specifier, modules }) {
  const targetPath = localImportPath({ source, specifier })
  if (!targetPath) {
    return null
  }
  const target = sourceLocation(directModuleBoundary(targetPath)?.filename ?? targetPath)
  const targetRole = target?.relative.replace(SOURCE_EXTENSION, "")
  for (const configuredModule of modules) {
    const relation = moduleTargetRelation({ source, target, targetRole, configuredModule })
    if (!relation) {
      continue
    }
    return moduleAccessViolation(relation)
  }
  return null
}

function moduleTargetRelation({ source, target, targetRole, configuredModule }) {
  const { directory, entry, role, modulePath } = configuredModule
  if (!entry || target?.root !== entry.root || !targetRole?.startsWith(role + "/")) {
    return null
  }
  const targetModule = target.absolute.replace(SOURCE_EXTENSION, "")
  // A same-named sibling file is not the directory's module entry.
  if (targetModule === directory) {
    return null
  }
  return {
    entry, modulePath,
    isEntry: targetModule === directory + "/index",
    isInternal: source.root === entry.root && source.relative.startsWith(role + "/"),
  }
}

function moduleAccessViolation({ entry, modulePath, isEntry, isInternal }) {
  if (!isInternal && !isEntry) {
    const publicEntry = entry.packageName ? "@xsaas/" + entry.packageName + "/" + entry.physicalRelative : "@/" + modulePath + "/index.ts"
    return "Import this module's public values and types through " + publicEntry + ". Its other files are private, including contracts."
  }
  if (isInternal && isEntry) {
    return "Module implementations import their contracts or private files directly, never their own public index."
  }
  return null
}
