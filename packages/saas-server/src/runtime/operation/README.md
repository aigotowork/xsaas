# API 共用语义与投影

拥有传输共用的 principal、scope、操作准入、错误协议和 OpenAPI 阅读模型。

HTTP runtime、Actions、OAuth、MCP 和 API 参考 UI 消费这些能力；领域业务规则留在所属服务。

| 路径 | 职责 |
| --- | --- |
| [operation.ts](<operation.ts>) | 统一策略执行、按请求复用准入和原生中间件 |
| [principal.ts](<principal.ts>) | 可信身份作用域、受众、scope 和会话投影 |
| [audience-guards.ts](audience-guards.ts) | 账户与团队凭据的原生受众门禁及其类型化拒绝文案；由选择这些能力的应用注入 |
| [scopes.ts](<scopes.ts>)、[admin-scopes.ts](<admin-scopes.ts>)、[scope-summary.ts](<scope-summary.ts>) | 公开/内部 scope 目录、合法授权与界面摘要 |
| [errors.ts](<errors.ts>)、[error-details.ts](<error-details.ts>)、[field-errors.ts](<field-errors.ts>)、[rate-limit-headers.ts](<rate-limit-headers.ts>) | 标准错误码、细节、字段定位与 quota header |
| [audience.ts](<audience.ts>)、[openapi-extensions.ts](<openapi-extensions.ts>) | 受众和 MCP 可见性声明 |
| [openapi-walk.ts](<openapi-walk.ts>)、[reference-model.ts](<reference-model.ts>) | 文档遍历与 API 参考界面模型 |
| [reference.ts](reference.ts)、[reference-paths.ts](reference-paths.ts) | 构建级共享参考视图、仅摘要的目录投影与统一单接口路径 |
| [reference-schema.ts](<reference-schema.ts>) | API schema 解读、字段投影与有界示例生成；由 reference-model 组合 |
| [api-catalog.ts](<api-catalog.ts>) | 公开 API discovery linkset 响应 |
| [shared-service-imports.test.ts](<shared-service-imports.test.ts>) | 同目录 *.test.ts 覆盖契约、权限、错误、投影及共享层导入边界 |

更改协议先读[API 内部设计](../../../../../docs/api/internals.md)；操作声明见[contracts](../../contracts/README.md)。

机器错误详情表拥有稳定原因 ID 与未经翻译的协议正文，依赖[纯参数类型](../../contracts/error-params.ts)，不依赖选定应用的文案全集。`ActionError` 仍在实际抛出点校验应用文案键和 ICU 参数；增加机器详情时同步保留真实服务拒绝的源码审计。

通用操作管线只消费可信组合传入的 `assertCapability` 和 `assertAudience`。只有声明了相应 capability 或较窄 bearer audience 的操作才需要对应 guard，缺失配置即拒绝执行；无此需求的应用不导入默认 CMS 或 API-key 界面文案。准入保持 capability → 身份/受众/scope → quota，并在同一次调用内复用成功或失败结果。默认 server 组合与 Vinext Action 适配负责提供原有 guard。
