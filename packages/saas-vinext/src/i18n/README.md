# 框架国际化适配

把纯 [i18n 运行时](../../../i18n/src/README.md)接入 Next/Vinext 请求和路由。独立 Vite SPA 直接使用纯 React Provider、scoped loader、自己的 router 和[浏览器 cookie HTTP helper](../../../i18n/src/locale-cookie.client.ts)。

| 文件 | 责任 |
| --- | --- |
| [locale.ts](locale.ts) | `getUserLocale()`；bearer 路径避开框架读取，网页路径保留 URL/cookie/账户/语言头优先级，仅在偏好步骤懒加载应用自己的存储读取 |
| [server.ts](server.ts) | React 请求缓存的 `getLocale`、`getMessages`、`getTranslations` 和错误展示翻译 |
| [new-account-locale.ts](new-account-locale.ts) | 新账户使用启用的入口语言，否则读取当前请求语言 |
| [navigation.ts](navigation.ts)、[navigation.client.tsx](navigation.client.tsx) | 宿主 Link、redirect 与框架 router 本地化 |

本目录不拥有语言列表、默认语言或文案。公共页面及 API/MCP 的显式语言翻译使用 `@xsaas/i18n/translator.ts`，不为翻译而读取框架 headers/cookies。测试随原生 I/O 边界迁入此目录；检查范围按根 [AGENTS](../../../../AGENTS.md#check-scope-and-ownership) 选择。

存储偏好的窄接口是选定应用 `server/request-locale.ts` 的 `readStoredLocale(): Promise<string | null>`。Starter 使用真实 `getCurrentSession()`；未选择身份能力的 Example 返回无存储偏好，让原有请求解析继续决定语言。通用流程不再依赖默认身份组合，也不复制解析规则。禁用检测、bearer、URL 或 cookie 已决定语言时，不加载这个接口。[解析回归](locale.test.ts)、[禁用能力回归](locale-disabled.test.ts)和 [Starter 实际组合回归](request-locale.test.ts)覆盖这些边界、请求间读取和失败传播。
