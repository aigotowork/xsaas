import { noUnusedModuleExportsRule } from "./no-unused-module-exports.js"
import { noObjectParamsInReactCacheRule } from "./no-object-params-in-react-cache.js"
import { noNextLinkInTranslatablePagesRule } from "./no-next-link-in-translatable-pages.js"
import { clientTranslationsUnderClientNamespaceRule } from "./client-translations-under-client-namespace.js"
import { requireFormMethodPostRule } from "./require-form-method-post.js"
import { noInlineStylesRule } from "./design-system/no-inline-styles.js"
import { requireSemanticAssetsRule } from "./design-system/require-semantic-assets.js"
import { requireComponentStoriesRule } from "./require-component-stories.js"
import { noHardcodedUiCopyRule } from "./i18n/no-hardcoded-ui-copy.js"
import { noD1TransactionsRule } from "./database/no-d1-transactions.js"
import architecturePlugin from "./architecture/index.js"

const plugin = {
  meta: {
    name: "project",
  },
  rules: {
    "no-unused-module-exports": noUnusedModuleExportsRule,
    "no-object-params-in-react-cache": noObjectParamsInReactCacheRule,
    "no-next-link-in-translatable-pages": noNextLinkInTranslatablePagesRule,
    "client-translations-under-client-namespace": clientTranslationsUnderClientNamespaceRule,
    "require-form-method-post": requireFormMethodPostRule,
    "no-inline-styles": noInlineStylesRule,
    "require-semantic-assets": requireSemanticAssetsRule,
    "require-component-stories": requireComponentStoriesRule,
    "no-hardcoded-ui-copy": noHardcodedUiCopyRule,
    "no-d1-transactions": noD1TransactionsRule,
    ...architecturePlugin.rules,
  },
}

export default plugin
