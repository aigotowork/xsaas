# 操作与配置契约

定义原生操作输入输出、准入策略和可复用配置 DTO。选定应用从域根选择能力，生成 HTTP、Actions、OpenAPI 与消费者；业务规则留在领域服务。

| 路径 | 职责 |
| --- | --- |
| [public/](public/README.md)、[admin/](admin/README.md)、[authentication/](authentication/README.md) | 公开、内部管理及账户恢复操作声明 |
| [browser/](browser/README.md) | 私有界面操作与原生读取投影 |
| [public-operation.ts](public-operation.ts)、[admin-operation.ts](admin-operation.ts)、[browser-operation.ts](browser-operation.ts) | 操作构造器与表面策略 |
| [browser-http.ts](browser-http.ts)、[browser-error.ts](browser-error.ts) | 从原有准入派生 cookie HTTP 策略及纯浏览器错误结构 |
| [invocation-diagnostic.ts](invocation-diagnostic.ts) | 有界 requestId/phase 的 wire 校验；常量与阶段词汇取自纯 runtime policy，startup 不导入此 schema |
| [browser-rpc-serialization.ts](browser-rpc-serialization.ts) | 浏览器与服务器共用的原生 RPC serializer 配置，保留显式 undefined 属性 |
| [openapi-metadata.ts](openapi-metadata.ts) | 操作标签、安全方案引用和 scope 要求的纯声明；不读取产品品牌或构建 HTTP 文档 |
| [policy.ts](policy.ts) | 产品无关的协议地址、资源/认证限制及显式应用身份推导 |
| [configuration.ts](configuration.ts) | 通用配置、feature 和 override DTO |
| [validation.ts](validation.ts)、[validation-messages.ts](validation-messages.ts)、[schemas/](schemas/README.md) | 共享原生校验、错误键和输入 schema |
| [action-error.ts](action-error.ts)、[error-params.ts](error-params.ts)、[contract-error.ts](contract-error.ts)、[types.ts](types.ts) | 按应用文案与 ICU 校验的操作错误、独立序列化参数、服务端错误清理和纯会话类型 |
| [domains.ts](domains.ts)、[openapi.ts](openapi.ts) | 合并启用域与显式契约图的构建期文档生成 |

精确规则见 [AGENTS.md](AGENTS.md)。产品身份、文案和能力选择由选定应用输入；通用 DTO/限制直接引用纯契约文件。原生 `type<T>()` 仅提供静态类型，声明了 Zod output 的操作才执行对应运行时响应校验。

操作声明直接消费纯标签与安全元数据；HTTP 文档构建器据此加入选定应用的品牌、地址和发布范围。[openapi.ts](openapi.ts) 是构建期生成入口，不属于浏览器可导入的契约图。

`ActionError` 的文案键和 ICU 参数仍由选定应用的 catalog 精确约束；机器错误详情由[原生协议表](../runtime/operation/error-details.ts)独立拥有，不要求应用提供未选择领域的界面文案。两者共用纯参数声明，会话类型直接消费[原生 session model](../modules/identity/sessions/model.ts)，避免跟随默认服务实现。

扩展操作先读[契约迁移](../../../../docs/development/contract-driven-migration.md)；传输执行见 [HTTP](../runtime/http/README.md)，应用能力装配见 [composition](../composition/README.md)。
