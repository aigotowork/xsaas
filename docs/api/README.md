# API、OAuth、MCP 与客户端

> [文档地图](../README.md)

新增能力调用已有领域服务，认证与租户规则见 [身份](../identity/README.md)。迁移已有 Action 前读 [契约迁移](../development/contract-driven-migration.md)；原生维护入口见 [API](../../packages/saas-server/src/runtime/http/README.md)与 [客户端包](../../packages/README.md)。公共与管理面有独立契约、scope 和 document。

| 何时需要 | 文档 | 负责内容 |
| --- | --- | --- |
| 内部原理 | [内部原理](internals.md) | 契约到 REST、OpenAPI、MCP 的实现边界 |
| 扩展能力 | [扩展能力](extending.md) | 新操作、scope、工具和领域注册 |
| 契约、SDK 与 CLI | [契约、SDK 与 CLI](contracts-and-clients.md) | 生成链与通信接口 |
| 客户端生成与交付 | [客户端工具链](client-toolchain.md) | 模板、构建、恢复、打包和本地运行 |
| API Key 系统 | [API Key 系统](key-system.md) | 凭据、权限和生命周期 |
| API Key 场景 | [API Key 场景](key-scenarios.md) | 用户和管理员的使用与验证 |
| API 参考界面 | [API 参考界面](reference-ui.md) | 文档展示与嵌入资产 |
