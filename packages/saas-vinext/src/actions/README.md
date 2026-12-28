# Vinext Server Actions 适配

将选定应用生成的 Actions 接到原生 procedure，并在命令成功后执行框架刷新。SPA 使用应用的 `generated/browser` HTTP 入口；本目录保留框架页面需要的 Action 适配。

| 路径 | 职责 |
| --- | --- |
| [contract-action.ts](contract-action.ts) | 调用应用注入的 operation factory，完成准入、原生调用及成功后 completion |
| [application-operation-context.ts](application-operation-context.ts) | 原生身份、管理员、CMS、analytics 和框架请求能力的默认组合，供明确选择这些领域的应用使用 |
| [application-cms.ts](application-cms.ts) | 为明确选择 CMS 的 Actions 组装完整服务并注入 native 路径刷新；提交后的刷新失败独立记录 |
| [safe-action.ts](safe-action.ts) | Next 错误边界、本地化反馈和 Action 追踪 |
| [completion/](completion/README.md) | 账户、管理、CMS、账单和工作区的框架刷新 |
| [contract-action.test.ts](contract-action.test.ts)、[api-key-actions.test.ts](api-key-actions.test.ts)、[cms-media-capability.test.ts](cms-media-capability.test.ts)、[application-cms.test.ts](application-cms.test.ts) | Action 准入、durable completion、CMS 工厂生命周期与能力门禁用例 |

原生实现位于 [server 浏览器绑定](../../../saas-server/src/runtime/http/browser/operations/README.md)，声明来源于 [contracts](../../../saas-server/src/contracts/README.md)。选定应用从一次域注册生成 `generated/actions`，不要增加页面转发 Action 或在共享 procedure 中调用 `next/cache`。

`onSuccess` 在原生调用成功后执行；刷新失败通过既有适配记录，不覆盖已提交结果。领域 KV/CDN purge 由服务负责。迁移说明见[契约迁移](../../../../docs/development/contract-driven-migration.md)。

CMS 的 `serverActionFactory` 选择 [application-cms.ts](application-cms.ts)，而 HTTP/RPC 继续选择 server 的 `createApplicationHttpCmsService`。这是框架边界的显式装配，与 `application-operation-context.ts` 一样由声明选择；它不是核心 utils，也不拥有产品是否安装 CMS 的决定。每次已准入调用创建自己的服务，旧/新路径与 locale 去重仍由原生 CMS writer 负责；scheduler 只取得原 publishing/cache 窄能力。

生成的 Action 从选定应用的 `server/action-context.ts` 导入 `createActionOperationContext`，作为必填 `createOperation: (policy: OperationPolicy) => Promise<OperationContext>` 传入通用适配器。每次调用先创建 request context、等待 `authorize()`，再创建业务 provider；`createContext` 和 `onSuccess` 保持各自职责。共享适配器不导入或重导出默认应用工厂。

默认原生组合显式提供原有 CMS guard、cookie/verified/live-admin 准入、可信 IP、语言、可变认证 cookie 和每次调用惰性 analytics；Starter 在应用入口选择它。未选择身份领域的应用使用真实框架请求信息和共享 fail-closed 策略，缺失的特权能力不能被调用。HTTP 默认组合在自己的组合根提供领域 guard。语言优先级由共享 locale resolver 负责，存储偏好读取由应用的 `server/request-locale.ts` 提供。
