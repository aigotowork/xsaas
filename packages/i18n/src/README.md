---
scope: shared-translation-runtime
status: active
owner: i18n
related: [../AGENTS.md, ../../../.controller/application-composition/xsaasr-1/tasks/configuration.md]
last_updated: 2026-11-07
---

# 国际化运行时

语言身份和文案由应用拥有；这个包负责纯语言策略、ICU 翻译、消息装载与 React 上下文。`@xsaas/app/*` 只在选定应用的构建/进程中绑定，不是运行时全局的“当前产品”，也没有默认 starter。

| 消费场景 | 入口与输入 |
| --- | --- |
| 声明产品语言 | [config.ts](config.ts) 的 `defineLocaleConfig({locales, defaultLocale, descriptors, enabled})`；应用自行导出 locale 常量 |
| React 组件翻译 | [client.ts](client.ts) 的 `useMessages`、`useLocale`、`useFormatter` |
| 提供 React 消息 | [provider.tsx](provider.tsx) 的 `AppIntlProvider({locale, messages, children})`；独立 Vite 与宿主挂载使用相同 props |
| 为 Provider 装载消息 | [client-messages.ts](client-messages.ts) 的 `getClientMessages({locale, namespaces})`；浏览器与服务端均可调用，只返回选择的 `Client.*` 子树 |
| 选择产品/Admin 消息 | [client-namespaces.ts](client-namespaces.ts) 的 `PRODUCT_MESSAGE_NAMESPACES`、`ADMIN_MESSAGE_NAMESPACES`；直接引用选定应用的真实 Provider scope |
| 无请求作用域的翻译 | [translator.ts](translator.ts) 的 `getMessages`、`getTranslator`、`translateMessage`，locale 必须显式提供 |
| 语言 URL | [locale-prefix.ts](locale-prefix.ts)、[localized-pathname.ts](localized-pathname.ts)、[routing/](routing/README.md) |
| 本地化绝对 URL | [absolute-localized-url.ts](absolute-localized-url.ts) 的 `absoluteLocalizedUrl({pathname,locale,baseUrl?})`；默认选定站点，也可显式保留请求 origin/base path |
| 浏览器语言选择 | [locale-cookie.client.ts](locale-cookie.client.ts) 的 `persistUserLocale`、`enterLocale`、`writeLocaleCookie` |
| 读取框架请求、导航 | [saas-vinext i18n](../../saas-vinext/src/i18n/README.md)，与纯 React 包分离 |

应用通过 `config/i18n/config.ts` 提供完整/启用语言集合、默认语言、格式化描述符和 cookie/header/timezone 常量；通过 `messages/<locale>/**/*.json` 提供文案；通过 `generated/i18n/{catalog.d.ts,messages.ts,resource-loaders.ts,fallbacks.ts}` 提供生成契约。类型和 runtime 都引用同一个选定应用，没有遗留的包内 `generated/catalog`。

[message-resources.ts](message-resources.ts) 的 `createMessageResources({namespaces, loaders})` 为每个 catalog 创建独立缓存。资源按 locale 和 namespace 去重；失败项会移除后重试；不同产品即使使用相同 locale/key 也不共享值。默认 [message-catalogs.ts](message-catalogs.ts) 实例只装配选定应用的生成 loader。显式 `loadCatalog` 才加载整种语言；Provider 与翻译器按 namespace 装载。没有跨语言补英文或按请求改写 module 全局 locale。

根 Provider、公共宿主分组、原生 OAuth consent 和两种 SPA 根的供给统一由应用 `config/i18n/client-scopes.ts` 声明。嵌套 Provider 替换父级消息；SPA 根需要完整覆盖其所有 screen 和反馈 hook。[scope 测试](client-namespaces.test.tsx)沿真实入口、别名和 Storybook 配置检查供给，[messages.test.ts](messages.test.ts)检查各语言结构，[application-locales.test.ts](application-locales.test.ts)检查另一种默认语言与禁用语言的路由，[message-resources.test.ts](message-resources.test.ts)检查多产品缓存隔离和导入重试。

供给扫描使用原生 TypeScript 语法读取静态和 lazy import，忽略注释、字符串示例和纯类型依赖；子级及独立 Provider 的入口阻断遍历，祖先目录保留当前嵌套 Provider 自己的入口。宿主动态挂载 wrapper 中的加载提示属于根供给，SPA 内部 screen 属于各自供给。[图分类回归](client-usage.test.ts)覆盖宿主/SPA 与营销/博客/文档嵌套边界，同时保留严格的未归属与闲置消息检查。实际 Storybook preview 的 SSR 供给测试先初始化框架 loader 使用的原生路由工厂，再调用应用 loader 和 decorator。

`persistUserLocale(locale)` 调用选定应用的 `generated/browser/preferences.ts#setUserLocaleAction`，保留既有结果 envelope。成功保存或处理保存失败后，调用者再执行 `enterLocale({locale, href})`，它先写设备 cookie，再导航新文档。仅显式选择语言和登录交接写 cookie；路由与缓存读取者不写。完整历史语义见[语言路由设计](../../../docs/i18n/routing.md)。

生成逻辑由 [tooling i18n](../../tooling/src/i18n/generate.mjs) 拥有，输出留在选定应用；审阅 ledger 位于该应用的 `messages/review-state.json`，不作为消息资源装载。测试与生成按根 [AGENTS](../../../AGENTS.md#check-scope-and-ownership) 选择；源码交接不宣称已经执行验证。
