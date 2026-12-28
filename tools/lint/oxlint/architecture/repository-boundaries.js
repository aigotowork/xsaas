import { importedRole, importVisitor, isTestSource, sourceLocation } from "./import-boundaries.js"

const SOURCE_EXTENSION = /[.][cm]?[jt]sx?$/
const RESOURCE_TYPES = new Set(["D1Database", "D1DatabaseSession", "D1PreparedStatement", "D1Result", "DrizzleD1Database", "CloudflareEnv", "SQL"])
const SERVICE_DOMAIN = /^lib\/(?:notifications|feedback|analytics|scheduler|maintenance|teams|workspaces|cms|billing|promotion|email|account|auth|api-keys|oauth|admin\/(?:teams|billing|team-billing-admin|promotion|database-inspector))(?:\/|$)/
const PURE_DOMAIN = /(?:^|\/)(?:model|policy)(?:\/|$)/
const DOMAIN_DECLARATION = /(?:^|\/)(?:[\w-]*contracts|types)$/
const REPOSITORY_VALUES = new Set([
  "lib/analytics/contracts", "lib/analytics/catalog/eligibility", "lib/api/admin-scopes", "lib/api/scopes",
  "lib/api-keys/audit-contracts", "lib/auth/registration-pattern", "lib/action-error",
  "lib/blog-routing", "lib/email/constants", "lib/oauth/protocol/client-identity",
  "lib/admin/database-inspector/execution/plan",
  "lib/billing/ledger/values", "lib/billing/commerce/facts/summary", "lib/scheduler/jobs",
  "lib/billing/catalog/pricing", "lib/billing/commerce/bindings",
  "lib/billing/ledger/contracts", "lib/billing/ledger/allocation", "lib/billing/queries/common",
  "lib/billing/queries/exceptions/selector", "lib/billing/commerce/fulfillment-summary",
  "lib/billing/commerce/facts/normalize", "lib/billing/commerce/invoice-lineage",
  "lib/promotion/referrals/rules", "lib/promotion/queries/pagination", "lib/promotion/claims/parameters",
  "lib/promotion/rewards/planning", "lib/promotion/rewards/attempts",
  "lib/promotion/referral-payments/recovery-read", "lib/promotion/referral-payments/persistence-policy",
  "lib/promotion/queries/usage", "lib/promotion/discounts/resources/limits",
  "utils/async/chunk", "utils/random-token", "i18n/config", "config/cms-collections", "lib/validation",
])

export const repositoryBoundariesRule = {
  meta: {
    type: "problem",
    docs: { description: "Keep services, repository contracts, persistence and application composition separate." },
    schema: [],
  },
  create(context) {
    const source = sourceLocation(context.filename)
    if (!source || isTestSource(source.relative)) {
      return {}
    }
    const domain = SERVICE_DOMAIN.test(source.relative)
    const notification = source.relative.startsWith("lib/notifications/")
    const pure = domain && PURE_DOMAIN.test(source.relative.replace(SOURCE_EXTENSION, ""))
    const repo = source.relative.startsWith("repo/")
    const contract = repo && source.relative.endsWith("/contracts.ts")
    const application = source.relative.startsWith("application/")
    const repoImports = new Set()
    if (!domain && !repo && !application) {
      return {}
    }
    const visitor = importVisitor({ context, check({ specifier, typeOnly }) {
      const target = importedRole({ source, specifier })?.replace(SOURCE_EXTENSION, "").replace(/\/index$/, "")
      if (application) {
        if (specifier === "drizzle-orm" || specifier.startsWith("drizzle-orm/") || target?.startsWith("db/")) {
          return "Application composition selects clients and resources; table queries and SQL belong in src/repo."
        }
        return null
      }
      if (!target) {
        return checkExternalImport({ specifier, pure, contract, domain, notification, repo })
      }
      return domain ? checkDomainImport({ target, typeOnly, pure, notification }) : checkRepositoryImport({ target, typeOnly, contract })
    } })
    return {
      ...visitor,
      ImportDeclaration(node) {
        const target = importedRole({ source, specifier: node.source.value })
        if (target?.startsWith("repo/")) {
          for (const specifier of node.specifiers) {
            repoImports.add(specifier.local.name)
          }
        }
        visitor.ImportDeclaration(node)
      },
      ImportExpression(node) {
        if (node.source.type !== "Literal" && !(node.source.type === "TemplateLiteral" && node.source.expressions.length === 0)) {
          context.report({ node, message: "Use literal module paths so the repository boundary can be checked." })
          return
        }
        visitor.ImportExpression(node)
      },
      CallExpression(node) {
        if (node.callee.type === "Identifier" && node.callee.name === "require") {
          context.report({ node, message: "Use static imports so the repository boundary can be checked." })
        }
      },
      TSTypeReference(node) {
        const name = node.typeName.type === "Identifier" ? node.typeName.name : node.typeName.right?.name
        if ((domain || contract) && (RESOURCE_TYPES.has(name) || ["SQLWrapper", "InferSelectModel", "InferInsertModel", "AnyColumn"].includes(name))) {
          context.report({ node, message: "Infrastructure resource types must not flow into service or repository contracts." })
        }
        const text = name === "ReturnType" ? context.sourceCode.getText(node) : ""
        const factory = text.match(/\btypeof\s+([A-Za-z_$][\w$]*)/)?.[1]
        const inline = text.match(/\btypeof\s+import\s*\(\s*(["'])([^"']+)\1\s*\)/)?.[2]
        const inlineRepo = inline && importedRole({ source, specifier: inline })?.startsWith("repo/")
        if ((domain || contract) && ((factory && repoImports.has(factory)) || inlineRepo)) {
          context.report({ node, message: "Declare service and repository contracts explicitly; do not derive them from concrete factories." })
        }
      },
    }
  },
}

function checkExternalImport({ specifier, pure, contract, domain, notification, repo }) {
  if (specifier === "server-only") {
    return pure || contract ? "Pure domain values and repository contracts cannot acquire server runtime boundaries." : null
  }
  const orm = specifier === "drizzle-orm" || specifier.startsWith("drizzle-orm/")
  const runtime = specifier.startsWith("cloudflare:") || ["next/headers", "next/server", "next/cache"].includes(specifier)
  if (((domain || contract) && (orm || runtime)) || notification || (repo && (runtime || specifier.startsWith("next/") || specifier.startsWith("node:")))) {
    return "Services and repository contracts cannot acquire infrastructure; repository clients receive their database explicitly."
  }
  return null
}

function checkDomainImport({ target, typeOnly, pure, notification }) {
  if (target === "db" || target.startsWith("db/") || (target.startsWith("repo/") && (!typeOnly || pure))) {
    return "Services consume repository interfaces with type-only imports; database queries and concrete repository factories belong outside the domain."
  }
  if (!notification) {
    return pure ? checkPureDomainImport({ target, typeOnly }) : null
  }
  return checkNotificationImport({ target, typeOnly, pure })
}

function checkPureDomainImport({ target, typeOnly }) {
  if (target.startsWith("lib/") && !PURE_DOMAIN.test(target) && !(typeOnly && DOMAIN_DECLARATION.test(target)) && !REPOSITORY_VALUES.has(target)) {
    return "Pure domain models and policies cannot depend on service implementations or composition."
  }
  return null
}

function checkNotificationImport({ target, typeOnly, pure }) {
  const own = target === "lib/notifications" || target.startsWith("lib/notifications/")
  const ownPure = /^lib\/notifications\/(?:model|policy)(?:\/|$)/.test(target)
  const values = /^(?:schemas|constants)(?:\/|$)/.test(target) || ["lib/validation", "lib/action-error", "i18n/config"].includes(target)
  if ((own && (!pure || ownPure)) || values || (!pure && typeOnly && target.startsWith("repo/"))) {
    return null
  }
  return "Notification services consume repository types, shared schemas and pure domain values; DB, repository clients and runtime helpers belong outside the domain."
}

function checkRepositoryImport({ target, typeOnly, contract }) {
  const pureModel = PURE_DOMAIN.test(target) && (typeOnly || !/^lib\/notifications\/model(?:\/|$)/.test(target))
  const declaration = typeOnly && target.startsWith("lib/") && DOMAIN_DECLARATION.test(target)
  const values = REPOSITORY_VALUES.has(target) && (!contract || typeOnly)
  if (pureModel || declaration || values || /^(?:repo|constants)(?:\/|$)/.test(target) || (target.startsWith("schemas/") && (!contract || typeOnly)) || (!contract && /^(?:db)(?:\/|$)/.test(target))) {
    return null
  }
  return "Repositories consume storage, repository contracts and explicit pure model/policy modules; services, request identity and mixed runtime helpers are outside this layer."
}
