# 语言路由

为 proxy、Worker、edge cache 和两种浏览器入口提供纯 locale 解析与 URL 策略。所有语言集合来自选定应用的 `config/i18n/config.ts`；没有框架请求读取，也不读取数据库来选择公共 URL。

| 入口 | 职责 |
| --- | --- |
| [resolve-locale.ts](resolve-locale.ts) | URL prefix → cookie → Accept-Language → default；通用语言协商函数接受显式语言集合 |
| [middleware.ts](middleware.ts)、[localized-paths.ts](localized-paths.ts) | 纯路由决策与机器端点分类 |
| [localize-href.ts](localize-href.ts)、[post-auth-target.ts](post-auth-target.ts) | 本地化目标、查询/hash 与登录交接 |
| [../locale-prefix.ts](../locale-prefix.ts)、[../localized-pathname.ts](../localized-pathname.ts) | 共享前缀与默认语言省略规则 |
| [../absolute-localized-url.ts](../absolute-localized-url.ts) | 在配置站点或显式 base URL 下生成本地化链接，保留 base path |

被停用语言仍属于完整 catalog，可以剥离旧前缀，但不能被 URL/cookie/header 协商重新启用。默认语言省略 URL 前缀；既有 OpenGraph card 例外保持不变。请求级账户偏好属于 [Vinext locale adapter](../../../saas-vinext/src/i18n/locale.ts)，不进入 edge resolver。详见[路由设计](../../../../docs/i18n/routing.md)。
