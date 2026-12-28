import { directModuleBoundary, importVisitor, isClientEntry, isNodeCapability, isRuntimeIo, localImportPath, sourceLocation } from "./import-boundaries.js"

export const noServerCapabilitiesInClientRule = {
  meta: {
    type: "problem",
    docs: { description: "Reject direct server capabilities in explicit use-client entry modules." },
    schema: [],
  },
  create(context) {
    const source = sourceLocation(context.filename)
    if (!source || !isClientEntry(context.sourceCode.ast)) {
      return {}
    }
    return importVisitor({ context, check({ specifier, typeOnly }) {
      if (typeOnly) {
        return null
      }
      const boundary = directModuleBoundary(localImportPath({ source, specifier }))
      if (!isRuntimeIo(specifier) && !isNodeCapability(specifier) && !(boundary?.serverOnly && !boundary.serverAction)) {
        return null
      }
      return "A use-client entry cannot load direct server capabilities or a module marked server-only. Read on the server and pass serializable props, or call a framework server action declared with use server. Erased import type declarations are allowed."
    } })
  },
}
