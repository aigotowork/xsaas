import { importedRole, importVisitor, isTestSource, sourceLocation } from "./import-boundaries.js"

const CORE_SOURCE = /^(?:lib|repo|utils|db|schemas|contracts|design-system\/lib)[/]/
const SOURCE_EXTENSION = /[.][cm]?[jt]sx?$/

// These established Web entrypoints select only their native request capabilities.
// The exact edges do not grant a lib/utils directory or an App Router exception.
const WEB_COMPOSITION_TARGETS = new Map([
  ["lib/contract-action.ts", new Set([
    "application/analytics", "application/identity", "application/identity/auth-actions",
  ])],
  ["utils/auth.ts", new Set([
    "application/identity/current-session",
  ])],
])

export const noAppImportsInCoreRule = {
  meta: {
    type: "problem",
    docs: { description: "Keep reusable core modules independent of application assembly and App Router implementations." },
    schema: [],
  },
  create(context) {
    const source = sourceLocation(context.filename)
    if (!source || !CORE_SOURCE.test(source.relative) || isTestSource(source.relative)) {
      return {}
    }
    return importVisitor({ context, check({ specifier }) {
      const target = importedRole({ source, specifier })?.replace(SOURCE_EXTENSION, "")
      const isApplication = target === "app" || target?.startsWith("app/")
        || target === "application" || target?.startsWith("application/")
      if (!isApplication) {
        return null
      }
      if (WEB_COMPOSITION_TARGETS.get(source.relative)?.has(target.replace(/\/index$/, ""))) {
        return null
      }
      return "Core modules must not depend on application assembly or App Router implementations, including type-only imports. Move the shared contract or behavior to its owning core module."
    } })
  },
}
