import { directModuleBoundary, importedRole, importVisitor, isRuntimeIo, isTestSource, localImportPath, sourceLocation } from "./import-boundaries.js"

const COMPONENT_SOURCE = /^(?:design-system[/]components|components)[/]/
const DOMAIN_LAYER = /^(?:app|application|actions|api|mcp|db|contracts|state|lib)(?:[/]|$)/
const SOURCE_EXTENSION = /[.][cm]?[jt]sx?$/
const PRESENTATION_LIB_MODULES = new Set(["lib/utils", "lib/validation-messages"])

export const noDomainImportsInDesignSystemRule = {
  meta: {
    type: "problem",
    docs: { description: "Keep shared presentation components independent of application domains and server I/O." },
    schema: [],
  },
  create(context) {
    const source = sourceLocation(context.filename)
    if (!source || !COMPONENT_SOURCE.test(source.relative) || isTestSource(source.relative)) {
      return {}
    }
    return importVisitor({ context, check({ specifier, typeOnly }) {
      const target = localImportPath({ source, specifier })
      const relative = importedRole({ source, specifier })?.replace(SOURCE_EXTENSION, "") ?? null
      if (DOMAIN_LAYER.test(relative ?? "") && !PRESENTATION_LIB_MODULES.has(relative)) {
        return "Shared presentation components must not depend on application assembly, App Router, actions, API/MCP, database, domain contracts, services, or application state, including type-only imports. Pass domain data and callbacks from the caller; lib/utils and lib/validation-messages are shared presentation helpers."
      }
      if (!typeOnly) {
        const boundary = directModuleBoundary(target)
        if (isRuntimeIo(specifier) || boundary?.serverOnly || boundary?.serverAction) {
          return "Shared presentation components must not load server I/O or direct server-only/use-server modules. Keep data access and actions with the caller and pass values or callbacks into the component."
        }
      }
      return null
    } })
  },
}
