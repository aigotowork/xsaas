import path from "node:path"

// Every route under [locale], including admin, must preserve the active locale.
// Plain next/link bypasses the project's localized navigation wrapper.
const LOCALE_SEGMENT = "/app/[locale]/"
const INTL_NAVIGATION_IMPORT = "@xsaas/saas-vinext/i18n/navigation.ts"

function normalizePath(filePath) {
  return path.resolve(filePath).replaceAll(path.sep, "/")
}

function isTranslatablePage(filePath) {
  const normalized = normalizePath(filePath)

  return normalized.includes(LOCALE_SEGMENT)
}

export const noNextLinkInTranslatablePagesRule = {
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow importing `next/link` in translatable pages; use `Link` from `@/i18n/navigation` instead.",
    },
    schema: [],
  },
  create(context) {
    if (!isTranslatablePage(context.filename)) {
      return {}
    }

    return {
      ImportDeclaration(node) {
        if (node.source?.value !== "next/link") {
          return
        }

        context.report({
          node: node.source,
          message: `Do not import "next/link" in translatable pages under app/[locale], including admin. Import { Link } from "${INTL_NAVIGATION_IMPORT}" so hrefs preserve the active locale.`,
        })
      },
    }
  },
}
