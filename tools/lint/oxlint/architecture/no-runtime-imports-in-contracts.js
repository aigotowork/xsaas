import { directModuleBoundary, importedRole, importVisitor, isRuntimeIo, isTestSource, localImportPath, sourceLocation } from "./import-boundaries.js"

const OPERATION_SOURCE = /^contracts[/](?:(?:public|admin|browser|authentication)[/]|(?:public|admin|browser)-operation[.][cm]?[jt]sx?$)/
const RUNTIME_LAYER = /^(?:db|actions|mcp)(?:[/]|$)|^api[/](?:(?:runtime|browser|resources|webhooks|middleware)(?:[/]|$)|(?:admin[/])?(?:routes(?:[/]|$)|(?:index|operation)(?:[.][cm]?[jt]sx?)?$))/
const TRANSPORT_MODULES = new Set(["@orpc/server", "hono"])

export const noRuntimeImportsInContractsRule = {
  meta: {
    type: "problem",
    docs: { description: "Keep operation declarations free of runtime I/O and handler implementations." },
    schema: [],
  },
  create(context) {
    const source = sourceLocation(context.filename)
    if (!source || !OPERATION_SOURCE.test(source.relative) || isTestSource(source.relative)) {
      return {}
    }
    return importVisitor({ context, check({ specifier, typeOnly }) {
      if (typeOnly) {
        return null
      }
      const target = localImportPath({ source, specifier })
      const relative = importedRole({ source, specifier })
      const boundary = directModuleBoundary(target)
      const transport = [...TRANSPORT_MODULES].some((name) => specifier === name || specifier.startsWith(name + "/"))
      if (!isRuntimeIo(specifier) && !transport && !RUNTIME_LAYER.test(relative ?? "") && !boundary?.serverOnly && !boundary?.serverAction) {
        return null
      }
      return "Operation contracts must not load runtime I/O, server-only modules, or handler implementations. Keep schemas and policy declarations pure; bind services in src/api/ or src/actions/operations/. Use import type for an erased type dependency."
    } })
  },
}
