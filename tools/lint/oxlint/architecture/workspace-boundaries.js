import { directModuleBoundary, importVisitor, isNodeCapability, isRuntimeIo, isTestSource, localImportPath, sourceLocation } from "./import-boundaries.js"
import { browserServerPath } from "./workspace-policy.mjs"

const BROWSER_PACKAGES = new Set(["saas-client", "saas-admin", "ui", "i18n"])

/** Enforce execution and product ownership even in modules without a use-client directive. */
export const workspaceBoundariesRule = {
  meta: {
    type: "problem",
    docs: { description: "Keep shared package dependencies directed toward reusable, environment-compatible capabilities." },
    schema: [],
  },
  create(context) {
    const source = sourceLocation(context.filename)
    if (!source?.workspaceRoot || isTestSource(source.absolute)) {
      return {}
    }
    return importVisitor({ context, check: ({ specifier, typeOnly }) => workspaceImportViolation({ source, specifier, typeOnly }) })
  },
}

function workspaceImportViolation({ source, specifier, typeOnly }) {
  const target = localImportPath({ source, specifier })
  const projection = selectedProjection(specifier)
  const applicationViolation = sharedApplicationViolation({ source, target, projection })
  if (applicationViolation) {
    return applicationViolation
  }
  const uiViolation = uiDependencyViolation({ source, target, projection })
  if (uiViolation) {
    return uiViolation
  }
  if (!isBrowserWorkspace(source) || typeOnly) {
    return null
  }
  return browserCapabilityViolation({ source, target, specifier, projection })
}

function selectedProjection(specifier) {
  return specifier.startsWith("@xsaas/app/") ? specifier.slice("@xsaas/app/".length) : null
}

function sharedApplicationViolation({ source, target, projection }) {
  if (source.packageName && !projection && target?.startsWith(source.workspaceRoot + "/apps/")) {
    return "Shared packages cannot import a concrete application. Consume the selected application's declared projection or an injected capability."
  }
  if (source.packageName && projection?.startsWith("host/")) {
    return "Shared packages cannot import selected host implementation. Framework behavior belongs in the host adapter."
  }
  return null
}

function uiDependencyViolation({ source, target, projection }) {
  const packageName = sourceLocation(target ?? "")?.packageName
  if (source.packageName === "ui" && ((packageName && !["ui", "i18n"].includes(packageName)) || projection?.startsWith("config/"))) {
    return "UI primitives accept data and callbacks; product features and service clients belong to their consumer."
  }
  return null
}

function isBrowserWorkspace(source) {
  return BROWSER_PACKAGES.has(source.packageName)
    || /\/apps\/[^/]+\/(?:client|admin)\/src\//.test(source.absolute)
}

function browserCapabilityViolation({ target, specifier, projection }) {
  const boundary = directModuleBoundary(target)
  const serverProjection = projection && browserServerPath(`/apps/selected/${projection}`)
  if (isRuntimeIo(specifier) || isNodeCapability(specifier) || /^next(?:\/|$)/.test(specifier)
    || (target && browserServerPath(target)) || serverProjection || boundary?.serverOnly || boundary?.serverAction) {
    return "Pure React/browser modules cannot load Next, Worker, Node or server implementations. Use pure contracts and the shared HTTP client; mount the same React entry from the host."
  }
  return null
}
